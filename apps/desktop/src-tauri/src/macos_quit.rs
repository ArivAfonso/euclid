//! Save before macOS ends the app from outside: Quit in the Dock, logging out,
//! shutting down.
//!
//! These call `terminate:` on the application. tao's app delegate has no say in
//! it, so the process ends without a close request and nothing is saved. AppKit
//! asks the delegate `applicationShouldTerminate:` first if it has that method,
//! and accepts "later" as the answer. This adds it: the renderer saves as for
//! any other close, then the outcome is passed on to AppKit. Answering "later"
//! rather than "no" matters for logging out, which a "no" would call off.

use std::sync::{
  OnceLock,
  atomic::{AtomicBool, Ordering},
};

use objc2::{
  MainThreadMarker, ffi,
  runtime::{AnyClass, AnyObject, Imp, Sel},
  sel,
};
use objc2_app_kit::NSApplication;
use tauri::{AppHandle, Manager};

const TERMINATE_NOW: usize = 1;
const TERMINATE_LATER: usize = 2;

static APP: OnceLock<AppHandle> = OnceLock::new();

/// AppKit is waiting for the answer to `applicationShouldTerminate:`
static WAITING: AtomicBool = AtomicBool::new(false);

extern "C-unwind" fn should_terminate(_: &AnyObject, _: Sel, _: &AnyObject) -> usize {
  let Some(window) = APP.get().and_then(|app| app.get_webview_window("main")) else {
    return TERMINATE_NOW;
  };
  WAITING.store(true, Ordering::SeqCst);
  crate::handle_close_request(&window.as_ref().window());
  TERMINATE_LATER
}

/// Call once, on the main thread, when the app is ready.
pub fn install(app: &AppHandle) {
  let Some(mtm) = MainThreadMarker::new() else { return };
  let Some(delegate) = NSApplication::sharedApplication(mtm).delegate() else {
    log::warn!("no app delegate; quitting from the Dock won't save first");
    return;
  };
  let _ = APP.set(app.clone());

  let delegate: &AnyObject = delegate.as_ref();
  let class: *const AnyClass = delegate.class();
  // SAFETY: the function has the signature of applicationShouldTerminate:
  // (`Q@:@`: returns NSUInteger, takes self, _cmd and the application), and
  // class_addMethod leaves a method the class already has alone.
  let added = unsafe {
    let imp: Imp = std::mem::transmute(should_terminate as extern "C-unwind" fn(&AnyObject, Sel, &AnyObject) -> usize);
    ffi::class_addMethod(class.cast_mut(), sel!(applicationShouldTerminate:), imp, c"Q@:@".as_ptr())
  };
  if !added.as_bool() {
    log::warn!("the app delegate already handles quitting; quitting from the Dock may not save first");
  }
}

/// Passes on how the close went, if AppKit is waiting to hear it. True if it
/// was: when `quit` is true, AppKit then ends the app itself.
pub fn answer(app: &AppHandle, quit: bool) -> bool {
  if !WAITING.swap(false, Ordering::SeqCst) {
    return false;
  }
  let answered = app.run_on_main_thread(move || {
    if let Some(mtm) = MainThreadMarker::new() {
      NSApplication::sharedApplication(mtm).replyToApplicationShouldTerminate(quit);
    }
  });
  answered.is_ok()
}
