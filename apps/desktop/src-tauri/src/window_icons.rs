//! Sharp title bar, Alt+Tab and taskbar icons on Windows.
//!
//! Tauri hands Windows one bitmap, the largest in icons/icon.ico (256 px), as
//! the window's small icon and sets no large one, so Windows shrinks it roughly
//! and the taskbar icon looks blurry. The .exe already embeds every size in
//! icon.ico, so this loads the two icons a window has from there, at the sizes
//! Windows asks for at the window's display scale.

use windows::{
  Win32::{
    Foundation::{HWND, LPARAM, WPARAM},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
      HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi},
      WindowsAndMessaging::{
        ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_DEFAULTCOLOR, LoadImageW, SM_CXICON, SM_CXSMICON,
        SendMessageW, WM_SETICON,
      },
    },
  },
  core::PCWSTR,
};

/// The resource id tauri-build embeds icon.ico under
const APP_ICON_RESOURCE_ID: u16 = 32512;

/// Call again when the window's scale factor changes.
pub fn apply(hwnd: HWND) {
  if let Err(err) = load_icons(hwnd) {
    log::warn!("could not set the window icons: {err}");
  }
}

fn load_icons(hwnd: HWND) -> windows::core::Result<()> {
  unsafe {
    let module = GetModuleHandleW(None)?;
    let dpi = GetDpiForWindow(hwnd);
    for (slot, metric) in [(ICON_SMALL, SM_CXSMICON), (ICON_BIG, SM_CXICON)] {
      let size = GetSystemMetricsForDpi(metric, dpi);
      // MAKEINTRESOURCEW: the id goes in the pointer itself
      let name = PCWSTR(APP_ICON_RESOURCE_ID as usize as *const u16);
      // Not LR_SHARED, which would return the first size loaded for every later one
      let icon = LoadImageW(Some(module.into()), name, IMAGE_ICON, size, size, LR_DEFAULTCOLOR)?;
      SendMessageW(hwnd, WM_SETICON, Some(WPARAM(slot as usize)), Some(LPARAM(icon.0 as isize)));
    }
  }
  Ok(())
}
