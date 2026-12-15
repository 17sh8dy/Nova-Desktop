/// Every address the window may open. The page passes a URL; anything not listed here is refused,
/// so the webview can never be used to open arbitrary links or programs.
const ALLOWED_LINKS: &[&str] = &[
    "https://atlas-website.shadylabs.workers.dev/",
    "https://vexa.shadylabs.workers.dev/",
    "https://nova-cut-site.shadylabs.workers.dev/",
    "https://replay-gg-site.shadylabs.workers.dev/",
    "https://nova-review.shadylabs.workers.dev/",
    "https://nova-help.shadylabs.workers.dev/",
    "https://nova-780.pages.dev/",
    "https://nova-780.pages.dev/account",
];

/// Opens an allowed link in the default browser.
#[tauri::command]
async fn open_link(url: String) -> Result<(), String> {
    if !ALLOWED_LINKS.contains(&url.as_str()) {
        return Err("That link isn't one Nova Desktop opens".into());
    }
    tauri::async_runtime::spawn_blocking(move || shell_open(&url))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(windows)]
fn shell_open(target: &str) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::Com::{
        CoInitializeEx, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let wide = |s: &str| -> Vec<u16> {
        std::ffi::OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    };
    let file = wide(target);
    let verb = wide("open");
    // SAFETY: both strings are NUL-terminated UTF-16 buffers that outlive the call. Shell
    // execution wants COM on the calling thread; a repeat or mismatched init is harmless here.
    let result = unsafe {
        CoInitializeEx(
            std::ptr::null(),
            (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32,
        );
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    // ShellExecuteW reports success with a value greater than 32.
    if result as isize > 32 {
        Ok(())
    } else {
        Err(format!("Windows couldn't open the link (code {})", result as isize))
    }
}

#[cfg(not(windows))]
fn shell_open(_target: &str) -> Result<(), String> {
    Err("Opening links is only supported on Windows for now".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_link])
        .run(tauri::generate_context!())
        .expect("error while running Nova Desktop");
}
