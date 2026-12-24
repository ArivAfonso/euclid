mod files;
mod fonts;
#[cfg(target_os = "macos")]
mod macos_quit;
mod menu_symbols;
#[cfg(windows)]
mod window_icons;

use std::{
  sync::Mutex,
  time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Theme, WebviewWindow, Window, WindowEvent, window::Color};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};

/// Window background before the page paints. Same values as the dark/light
/// boot colours in `index.html`.
const DARK_BACKGROUND: Color = Color(0x17, 0x17, 0x17, 0xff);
const LIGHT_BACKGROUND: Color = Color(0xff, 0xff, 0xff, 0xff);

/// The window starts hidden (`visible: false` in tauri.conf.json) and the
/// renderer shows it after its first frame. If the renderer never does (a
/// script error, a slow first dev-server load), show it anyway after this long.
const SHOW_FALLBACK: Duration = Duration::from_secs(3);

/// How long the renderer gets to answer a close request before the window
/// closes anyway (it crashed, or never loaded).
const CLOSE_GRACE: Duration = Duration::from_secs(4);

/// How long it then gets to save. Only a save that hangs takes this long; the
/// limit keeps the window closable.
const SAVE_GRACE: Duration = Duration::from_secs(60);

/// Log files rotate at this size, keeping one previous file.
const LOG_FILE_SIZE: u128 = 5 * 1024 * 1024;

/// When the window closes even without the renderer's go-ahead. Set while a
/// close request is with the renderer, so clicking Close again while it saves
/// doesn't start a second save.
static CLOSE_DEADLINE: Mutex<Option<Instant>> = Mutex::new(None);

fn close_deadline() -> std::sync::MutexGuard<'static, Option<Instant>> {
  CLOSE_DEADLINE.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Opens the webview devtools (Help → Developer Tools), or brings them
/// forward if already open. There's no toggle: WebView2 can't report or close
/// its devtools window, so the user closes it themselves.
/// Debug builds only; release builds ignore it.
#[tauri::command]
fn open_devtools(window: WebviewWindow) {
  #[cfg(debug_assertions)]
  window.open_devtools();
  #[cfg(not(debug_assertions))]
  let _ = window;
}

/// The renderer got `prepare-close` and starts saving: give it time to finish.
#[tauri::command]
fn close_saving() {
  if let Some(deadline) = close_deadline().as_mut() {
    *deadline = Instant::now() + SAVE_GRACE;
  }
}

/// The renderer couldn't save after `prepare-close`, so the window stays open.
/// It says so on the page, which has to be in view: the close can come from
/// the menu bar or the taskbar with the window minimized.
#[tauri::command]
fn keep_open(window: WebviewWindow) {
  *close_deadline() = None;
  #[cfg(target_os = "macos")]
  macos_quit::answer(window.app_handle(), false);
  let _ = window.unminimize();
  let _ = window.show();
  let _ = window.set_focus();
}

/// The renderer has saved after `prepare-close`; close the window now.
#[tauri::command]
fn confirm_close(window: WebviewWindow) -> Result<(), String> {
  finish_close(&window.as_ref().window()).map_err(|err| err.to_string())
}

/// Closes the window for good, which ends the app.
fn finish_close(window: &Window) -> tauri::Result<()> {
  // Quitting from the Dock: macOS is waiting to end the app itself
  #[cfg(target_os = "macos")]
  if macos_quit::answer(window.app_handle(), true) {
    return Ok(());
  }
  window.destroy()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
  version: String,
  tauri_version: &'static str,
  /// WebView2 on Windows, WebKit on macOS and Linux. `None` if it can't be read.
  webview_version: Option<String>,
  os: &'static str,
  arch: &'static str,
}

/// Versions for Help → About and System Info.
#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
  AppInfo {
    version: app.package_info().version.to_string(),
    tauri_version: tauri::VERSION,
    webview_version: tauri::webview_version().ok(),
    os: std::env::consts::OS,
    arch: std::env::consts::ARCH,
  }
}

/// Save before close, for the OS close button, Alt+F4 and the titlebar's own
/// Close button (which asks for a close rather than destroying the window),
/// and for quitting from the Dock (macos_quit.rs).
/// The close is held while the renderer saves: it answers with `close_saving`,
/// then `confirm_close`, or `keep_open` if the save failed. If it doesn't
/// answer in time, the window closes anyway.
fn handle_close_request(window: &Window) {
  {
    let mut deadline = close_deadline();
    if deadline.is_some() {
      return;
    }
    *deadline = Some(Instant::now() + CLOSE_GRACE);
  }

  if let Err(err) = window.emit_to(window.label(), "prepare-close", ()) {
    log::warn!("could not ask the renderer to save before closing: {err}");
    let _ = finish_close(window);
    return;
  }

  let window = window.clone();
  std::thread::spawn(move || {
    loop {
      // Kept open: a later close request starts its own thread
      let Some(deadline) = *close_deadline() else { return };
      let left = deadline.saturating_duration_since(Instant::now());
      if left.is_zero() {
        break;
      }
      std::thread::sleep(left);
    }
    log::warn!("renderer did not confirm the close in time; closing anyway");
    let _ = finish_close(&window);
  });
}

/// Turns off WebView2's browser shortcuts (F5 and Ctrl+R reload, Ctrl+F find,
/// Ctrl+P print, Ctrl+G, Ctrl+Shift+I and so on). Several clash with editor
/// hotkeys, and a reload would throw away unsaved work.
#[cfg(windows)]
fn disable_browser_accelerators(window: &WebviewWindow) -> tauri::Result<()> {
  window.with_webview(|webview| unsafe {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows_core::Interface;

    let settings = webview
      .controller()
      .CoreWebView2()
      .and_then(|core| core.Settings())
      .and_then(|settings| settings.cast::<ICoreWebView2Settings3>());
    match settings {
      Ok(settings) => {
        if let Err(err) = settings.SetAreBrowserAcceleratorKeysEnabled(false) {
          log::warn!("could not disable browser accelerator keys: {err}");
        }
      }
      Err(err) => log::warn!("WebView2 settings unavailable: {err}"),
    }
  })
}

/// Menu item id for the macOS app menu's Quit (see `macos_menu`).
#[cfg(target_os = "macos")]
const QUIT_MENU_ID: &str = "quit";

/// Tauri's default macOS menu bar (app menu, Edit, View, Window, Help), with
/// one change: Quit (Cmd+Q) closes the window instead of terminating the app.
///
/// The stock Quit item sends `terminate:`, which tao doesn't intercept, so the
/// process ends without a `CloseRequested` event and the open project is never
/// saved. Closing the window runs the same save-then-close handshake as the
/// red traffic light, and the app exits once its only window is gone.
#[cfg(target_os = "macos")]
fn macos_menu(app: &AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
  use tauri::menu::{Menu, MenuItem, MenuItemKind};

  let menu = Menu::default(app)?;
  if let Some(MenuItemKind::Submenu(app_menu)) = menu.items()?.into_iter().next() {
    // Quit is the last item of the app menu
    if let Some(quit @ MenuItemKind::Predefined(_)) = app_menu.items()?.pop() {
      app_menu.remove(&quit)?;
    }
    let name = &app.package_info().name;
    app_menu.append(&MenuItem::with_id(app, QUIT_MENU_ID, format!("Quit {name}"), true, Some("CmdOrCtrl+Q"))?)?;
  }
  Ok(menu)
}

/// `euclid.log` in the app's log folder (on Windows,
/// `%LOCALAPPDATA%\com.euclid.app\logs`), plus the terminal in dev builds.
/// The renderer writes here through `src/platform/log.ts`.
fn log_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
  let mut builder = tauri_plugin_log::Builder::new()
    .clear_targets()
    .target(Target::new(TargetKind::LogDir {
      file_name: Some("euclid".into()),
    }))
    .max_file_size(LOG_FILE_SIZE)
    .rotation_strategy(RotationStrategy::KeepOne);

  if cfg!(debug_assertions) {
    builder = builder.target(Target::new(TargetKind::Stdout)).level(log::LevelFilter::Debug);
  } else {
    builder = builder.level(log::LevelFilter::Info);
  }
  builder.build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();

  #[cfg(target_os = "macos")]
  let builder = builder.menu(macos_menu).on_menu_event(|app, event| {
    if event.id() == QUIT_MENU_ID {
      match app.get_webview_window("main") {
        Some(window) => {
          if let Err(err) = window.close() {
            log::warn!("could not close the window to quit: {err}");
            app.exit(0);
          }
        }
        None => app.exit(0),
      }
    }
  });

  builder
    .plugin(log_plugin())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .invoke_handler(tauri::generate_handler![
      app_info,
      close_saving,
      confirm_close,
      keep_open,
      open_devtools,
      files::open_file_dialog,
      files::save_file_dialog,
      fonts::system_font_file,
      menu_symbols::set_menu_symbols,
    ])
    .on_window_event(|window, event| {
      // The icons are sized for one display scale
      #[cfg(windows)]
      if let WindowEvent::ScaleFactorChanged { .. } = event
        && let Ok(hwnd) = window.hwnd()
      {
        window_icons::apply(hwnd);
      }
      if let WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        handle_close_request(window);
      }
    })
    .setup(|app| {
      let window = app
        .get_webview_window("main")
        .expect("the main window is declared in tauri.conf.json");

      let dark = matches!(window.theme(), Ok(Theme::Dark));
      window.set_background_color(Some(if dark { DARK_BACKGROUND } else { LIGHT_BACKGROUND }))?;

      #[cfg(windows)]
      window_icons::apply(window.hwnd()?);

      // Dev builds keep the shortcuts (reload and devtools are useful there)
      #[cfg(windows)]
      if !cfg!(debug_assertions) {
        disable_browser_accelerators(&window)?;
      }

      #[cfg(target_os = "macos")]
      macos_quit::install(app.handle());

      let fallback = window.clone();
      std::thread::spawn(move || {
        std::thread::sleep(SHOW_FALLBACK);
        if !fallback.is_visible().unwrap_or(true) {
          let _ = fallback.show();
          let _ = fallback.set_focus();
        }
      });

      log::info!("Euclid {} started", app.package_info().version);
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
