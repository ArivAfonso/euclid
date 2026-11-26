//! Installed fonts for the renderer.
//!
//! One narrow command: the file of an installed font, by family name, so the
//! editor can turn text set in a system font into vector paths (opentype.js
//! needs the font's bytes). It replaces `window.queryLocalFonts()`, which only
//! Chromium has and which WebView2 keeps behind a permission prompt the app
//! never shows. The renderer gets font files only, by family name, never paths
//! or other files.

use std::sync::OnceLock;

use fontdb::{Database, FaceInfo, Style};
use tauri::ipc::Response;

/// The system fonts, scanned once (a few hundred milliseconds on Windows).
fn database() -> &'static Database {
  static DATABASE: OnceLock<Database> = OnceLock::new();
  DATABASE.get_or_init(|| {
    let mut database = Database::new();
    database.load_system_fonts();
    log::info!("found {} installed font faces", database.len());
    database
  })
}

fn has_family(face: &FaceInfo, family: &str) -> bool {
  face.families.iter().any(|(name, _)| name.eq_ignore_ascii_case(family))
}

/// How far a face is from the wanted weight and style; lower is closer.
fn distance(face: &FaceInfo, weight: u16, italic: bool) -> u32 {
  let style_miss = (face.style != Style::Normal) != italic;
  u32::from(face.weight.0.abs_diff(weight)) + if style_miss { 10_000 } else { 0 }
}

/// Picks the installed face of `family` closest to `weight` and `italic`.
pub fn closest_face<'a>(faces: impl Iterator<Item = &'a FaceInfo>, family: &str, weight: u16, italic: bool) -> Option<&'a FaceInfo> {
  faces
    .filter(|face| has_family(face, family))
    .min_by_key(|face| distance(face, weight, italic))
}

/// TrueType / OpenType collections hold several fonts in one file; opentype.js
/// can't read them.
fn is_collection(data: &[u8]) -> bool {
  data.starts_with(b"ttcf")
}

/// The font file of an installed family's face closest to `weight` (default
/// 400) and `italic`. An empty response means it isn't installed, or comes
/// only in a font collection.
#[tauri::command]
pub async fn system_font_file(family: String, weight: Option<u16>, italic: Option<bool>) -> Result<Response, String> {
  tauri::async_runtime::spawn_blocking(move || {
    let database = database();
    let Some(face) = closest_face(database.faces(), family.trim(), weight.unwrap_or(400), italic.unwrap_or(false)) else {
      return Response::new(Vec::new());
    };
    let bytes = database
      .with_face_data(face.id, |data, _index| if is_collection(data) { Vec::new() } else { data.to_vec() })
      .unwrap_or_default();
    Response::new(bytes)
  })
  .await
  .map_err(|err| err.to_string())
}
