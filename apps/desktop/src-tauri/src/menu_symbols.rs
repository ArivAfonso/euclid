//! SF Symbols beside the menu bar's own commands.
//!
//! macOS 26 puts a symbol beside the standard items it knows (Undo, Copy,
//! Paste...) by itself, and lines every item in that group up with it. The
//! app's own commands got none, so menus mixed icons with bare, oddly indented
//! text. Tauri's menu API can't set SF Symbols, so the renderer names one per
//! command and this sets it on the built NSMenuItem.

use serde::Deserialize;
use tauri::AppHandle;

#[derive(Deserialize)]
pub struct MenuSymbol {
  /// Title of the top-level menu ("Edit")
  menu: String,
  /// Title of the item in it ("Duplicate")
  item: String,
  /// SF Symbol name ("plus.square.on.square")
  symbol: String,
}

/// Sets `symbols` on the installed menu bar. Call after each `setAsAppMenu`:
/// a rebuilt menu has fresh items. No-op before macOS 26 (whose menus have
/// no symbols, so ours shouldn't either) and off macOS.
#[tauri::command]
pub fn set_menu_symbols(app: AppHandle, symbols: Vec<MenuSymbol>) -> Result<(), String> {
  #[cfg(target_os = "macos")]
  app.run_on_main_thread(move || macos::apply(&symbols)).map_err(|err| err.to_string())?;
  #[cfg(not(target_os = "macos"))]
  let _ = (app, symbols);
  Ok(())
}

#[cfg(target_os = "macos")]
mod macos {
  use objc2::MainThreadMarker;
  use objc2_app_kit::{NSApplication, NSImage};
  use objc2_foundation::{NSProcessInfo, NSString};

  pub fn apply(symbols: &[super::MenuSymbol]) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    if NSProcessInfo::processInfo().operatingSystemVersion().majorVersion < 26 {
      return;
    }
    let Some(main_menu) = NSApplication::sharedApplication(mtm).mainMenu() else { return };
    for entry in symbols {
      let Some(top) = main_menu.itemWithTitle(&NSString::from_str(&entry.menu)) else { continue };
      let Some(submenu) = top.submenu() else { continue };
      let Some(item) = submenu.itemWithTitle(&NSString::from_str(&entry.item)) else { continue };
      let image = NSImage::imageWithSystemSymbolName_accessibilityDescription(&NSString::from_str(&entry.symbol), None);
      if image.is_none() {
        log::warn!("No SF Symbol named {:?} for menu item {:?}", entry.symbol, entry.item);
      }
      item.setImage(image.as_deref());
    }
  }
}
