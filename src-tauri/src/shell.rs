//! Opening links and apps through the Windows shell, the same way a double-click would.

use std::path::Path;

/// Quotes arguments for a Windows command line.
pub fn join_args(args: &[String]) -> String {
    args.iter()
        .map(|a| {
            if a.is_empty() || a.contains([' ', '\t', '"']) {
                format!("\"{}\"", a.replace('"', "\\\""))
            } else {
                a.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(windows)]
pub fn open(target: &str, params: Option<&str>, dir: Option<&Path>) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE};
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    fn wide(s: &std::ffi::OsStr) -> Vec<u16> {
        s.encode_wide().chain(std::iter::once(0)).collect()
    }
    let file = wide(target.as_ref());
    let verb = wide("open".as_ref());
    let params = params.filter(|p| !p.is_empty()).map(|p| wide(p.as_ref()));
    let dir = dir.map(|d| wide(d.as_os_str()));
    // SAFETY: every pointer is a NUL-terminated UTF-16 buffer (or null) that outlives the call.
    // Shell execution wants COM on the calling thread; a repeat or mismatched init is harmless.
    let result = unsafe {
        CoInitializeEx(std::ptr::null(), (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32);
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            params.as_ref().map_or(std::ptr::null(), |p| p.as_ptr()),
            dir.as_ref().map_or(std::ptr::null(), |d| d.as_ptr()),
            SW_SHOWNORMAL,
        )
    };
    // ShellExecuteW reports success with a value greater than 32.
    if result as isize > 32 {
        Ok(())
    } else {
        Err(format!("Windows couldn't open it (code {})", result as isize))
    }
}

#[cfg(not(windows))]
pub fn open(_target: &str, _params: Option<&str>, _dir: Option<&Path>) -> Result<(), String> {
    Err("Only supported on Windows for now".into())
}

#[cfg(test)]
mod tests {
    use super::join_args;

    #[test]
    fn quotes_only_when_needed() {
        let args = vec!["--a".to_string(), "two words".to_string(), String::new()];
        assert_eq!(join_args(&args), r#"--a "two words" """#);
    }
}
