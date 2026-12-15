//! Finding and launching installed applications.
//!
//! Discovery reads the Start Menu shortcut folders (per-user and all-users). That is where
//! installers register what people think of as "their apps", it is a few hundred small files, and
//! reading it takes milliseconds, so a scan is cheap enough to run on demand instead of polling.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct App {
    pub name: String,
    pub path: String,
}

/// Shortcut names that are almost never what someone is looking for in a launcher.
const NOISE: &[&str] = &[
    "uninstall",
    "readme",
    "read me",
    "release notes",
    "documentation",
    "license",
    "website",
];

const MAX_DEPTH: usize = 6;

fn roots() -> Vec<PathBuf> {
    const PROGRAMS: &str = r"Microsoft\Windows\Start Menu\Programs";
    ["APPDATA", "ProgramData"]
        .iter()
        .filter_map(|var| std::env::var_os(var))
        .map(|base| PathBuf::from(base).join(PROGRAMS))
        .collect()
}

/// Walks the Start Menu folders and returns every launchable shortcut, deduplicated by name
/// (the per-user copy wins) and sorted alphabetically.
pub fn scan() -> Vec<App> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for root in roots() {
        walk(&root, 0, &mut seen, &mut out);
    }
    out.sort_by_cached_key(|a| a.name.to_lowercase());
    out
}

fn walk(dir: &Path, depth: usize, seen: &mut HashSet<String>, out: &mut Vec<App>) {
    if depth > MAX_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        let path = entry.path();
        if kind.is_dir() {
            walk(&path, depth + 1, seen, out);
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(str::to_ascii_lowercase);
        if !matches!(ext.as_deref(), Some("lnk" | "url" | "appref-ms")) {
            continue;
        }
        let Some(name) = path.file_stem().and_then(|s| s.to_str()) else { continue };
        let key = name.to_lowercase();
        if NOISE.iter().any(|w| key.contains(w)) || !seen.insert(key) {
            continue;
        }
        out.push(App {
            name: name.to_string(),
            path: path.to_string_lossy().into_owned(),
        });
    }
}

pub fn load_cache(file: &Path) -> Vec<App> {
    fs::read(file)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn save_cache(file: &Path, apps: &[App]) {
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_vec(apps) {
        // Write then rename so a crash mid-write never leaves a half-written cache behind.
        let tmp = file.with_extension("json.tmp");
        if fs::write(&tmp, json).is_ok() {
            let _ = fs::rename(&tmp, file);
        }
    }
}

/// Opens a shortcut the way Explorer would (double-click semantics).
#[cfg(windows)]
pub fn launch(path: &str) -> Result<(), String> {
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
    let file = wide(path);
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
        Err(format!("Windows could not open this app (code {})", result as isize))
    }
}

#[cfg(not(windows))]
pub fn launch(_path: &str) -> Result<(), String> {
    Err("Launching apps is only supported on Windows for now".into())
}
