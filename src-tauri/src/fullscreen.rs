//! F11 full screen.
//!
//! A window that covers a monitor can be handed straight to the display, skipping the desktop
//! compositor. Some graphics drivers lose the mouse pointer when that happens: it stops being
//! drawn although hovering still works. A window that is even slightly see-through has to be
//! composited, so full screen uses an opacity one step below solid, which the eye can't tell apart.

use tauri::WebviewWindow;

#[tauri::command]
pub fn toggle_fullscreen(window: WebviewWindow) -> Result<(), String> {
    let on = !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(on).map_err(|e| e.to_string())?;
    #[cfg(windows)]
    keep_composited(window.hwnd().map_err(|e| e.to_string())?.0.cast(), on);
    Ok(())
}

#[cfg(windows)]
fn keep_composited(hwnd: windows_sys::Win32::Foundation::HWND, on: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, SetLayeredWindowAttributes, SetWindowLongW, GWL_EXSTYLE, LWA_ALPHA, WS_EX_LAYERED,
    };

    // SAFETY: the handle belongs to a live window, and no pointers are passed.
    unsafe {
        let style = GetWindowLongW(hwnd, GWL_EXSTYLE);
        if on {
            SetWindowLongW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED as i32);
            SetLayeredWindowAttributes(hwnd, 0, 254, LWA_ALPHA);
        } else {
            SetWindowLongW(hwnd, GWL_EXSTYLE, style & !(WS_EX_LAYERED as i32));
        }
    }
}
