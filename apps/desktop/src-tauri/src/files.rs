//! Native Save and Open dialogs for the renderer.
//!
//! These two commands are the renderer's only access to the filesystem. It can
//! write bytes to a path the user has just picked in a Save dialog, and read the
//! one file the user has just picked in an Open dialog. There is no general file
//! API, so a compromised page can't read or write anything the user didn't pick.
//!
//! File contents travel as raw bytes, never JSON or base64.

use std::{borrow::Cow, fs::File, io::Read, path::PathBuf};

use percent_encoding::percent_decode_str;
use serde::Deserialize;
use tauri::{
  WebviewWindow,
  ipc::{InvokeBody, Request, Response},
};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

/// Header that carries `SaveOptions` as percent-encoded JSON, because the
/// request body is the file itself. Must match `src/platform/files.ts`.
const SAVE_OPTIONS_HEADER: &str = "x-euclid-save-options";

#[derive(Deserialize)]
pub struct FileFilter {
  name: String,
  extensions: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveOptions {
  default_name: String,
  title: Option<String>,
  #[serde(default)]
  filters: Vec<FileFilter>,
}

fn dialog_for(window: &WebviewWindow, title: Option<String>, filters: &[FileFilter]) -> FileDialogBuilder<tauri::Wry> {
  let mut dialog = window.dialog().file().set_parent(window);
  if let Some(title) = title {
    dialog = dialog.set_title(title);
  }
  for filter in filters {
    let extensions: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
    dialog = dialog.add_filter(&filter.name, &extensions);
  }
  dialog
}

fn save_options(request: &Request<'_>) -> Result<SaveOptions, String> {
  let header = request
    .headers()
    .get(SAVE_OPTIONS_HEADER)
    .ok_or("missing save options")?
    .to_str()
    .map_err(|err| err.to_string())?;
  let json = percent_decode_str(header)
    .decode_utf8()
    .map_err(|err| err.to_string())?;
  serde_json::from_str(&json).map_err(|err| err.to_string())
}

/// Shows a Save dialog and writes the request body to the chosen path.
/// Returns the path, or `None` if the user cancelled.
#[tauri::command]
pub async fn save_file_dialog(window: WebviewWindow, request: Request<'_>) -> Result<Option<PathBuf>, String> {
  let options = save_options(&request)?;
  let bytes: Cow<[u8]> = match request.body() {
    InvokeBody::Raw(bytes) => Cow::Borrowed(bytes),
    // Tauri's fallback IPC (if its custom protocol ever fails) sends bytes as a JSON array
    InvokeBody::Json(value) => Cow::Owned(
      serde_json::from_value(value.clone()).map_err(|_| "expected the file contents as bytes")?,
    ),
  };

  // Blocks this async worker until the dialog closes, not the main thread
  let picked = dialog_for(&window, options.title, &options.filters)
    .set_file_name(options.default_name)
    .blocking_save_file();
  let Some(picked) = picked else {
    return Ok(None);
  };

  let path = picked.into_path().map_err(|err| err.to_string())?;
  std::fs::write(&path, &bytes).map_err(|err| format!("could not write {}: {err}", path.display()))?;
  log::info!("saved {} ({} bytes)", path.display(), bytes.len());
  Ok(Some(path))
}

/// Shows an Open dialog and returns the picked file as one byte buffer:
/// the file name's UTF-8 length as a little-endian u32, the name, then the
/// file's contents. An empty buffer means the user cancelled.
#[tauri::command]
pub async fn open_file_dialog(
  window: WebviewWindow,
  title: Option<String>,
  filters: Vec<FileFilter>,
) -> Result<Response, String> {
  let Some(picked) = dialog_for(&window, title, &filters).blocking_pick_file() else {
    return Ok(Response::new(Vec::new()));
  };

  let path = picked.into_path().map_err(|err| err.to_string())?;
  let name = path
    .file_name()
    .map(|name| name.to_string_lossy().into_owned())
    .unwrap_or_default();
  let name_len = u32::try_from(name.len()).map_err(|_| "file name too long")?;

  let read_error = |err: std::io::Error| format!("could not read {}: {err}", path.display());
  let mut file = File::open(&path).map_err(read_error)?;
  let size = file.metadata().map(|meta| meta.len() as usize).unwrap_or(0);

  let mut buffer = Vec::with_capacity(4 + name.len() + size);
  buffer.extend_from_slice(&name_len.to_le_bytes());
  buffer.extend_from_slice(name.as_bytes());
  file.read_to_end(&mut buffer).map_err(read_error)?;
  Ok(Response::new(buffer))
}
