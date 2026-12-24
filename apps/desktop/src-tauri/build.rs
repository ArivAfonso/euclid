/// The app's own commands. Declaring them here gives each one an
/// `allow-<command>` permission, and Tauri then refuses any command a
/// capability doesn't grant (capabilities/default.json). Without this list,
/// every registered command is callable from any page in the app.
const COMMANDS: &[&str] = &[
  "app_info",
  "close_saving",
  "confirm_close",
  "keep_open",
  "open_devtools",
  "open_file_dialog",
  "save_file_dialog",
  "system_font_file",
];

fn main() {
  tauri_build::try_build(
    tauri_build::Attributes::new()
      .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
  )
  .expect("failed to run tauri-build");
}
