//! Finding Nova desktop apps without crawling the disk.
//!
//! Sources, most reliable first: the product's own install manifest, Windows' installed-apps list,
//! then a handful of standard install folders. Each is a few registry reads or file checks. If none
//! finds the app, the answer is "not detected", never "not installed".

use crate::catalog::{AppHints, Product};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    Manifest,
    Registry,
    Folder,
    Manual,
}

#[derive(Clone, Debug)]
pub struct Found {
    pub path: PathBuf,
    pub source: Source,
    pub version: Option<String>,
    pub args: Vec<String>,
}

/// One entry from Windows' installed-apps (uninstall) list.
#[derive(Default)]
pub struct Installed {
    name: String,
    version: Option<String>,
    icon: Option<String>,
    location: Option<String>,
    uninstaller: Option<String>,
}

fn env_path(var: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(PathBuf::from)
}

pub fn manifest_dirs() -> Vec<PathBuf> {
    [env_path("LOCALAPPDATA"), env_path("ProgramData")]
        .into_iter()
        .flatten()
        .map(|base| base.join("Nova").join("Products"))
        .collect()
}

#[derive(Deserialize)]
struct Manifest {
    schema: u32,
    id: String,
    executable: PathBuf,
    version: Option<String>,
    #[serde(default)]
    args: Vec<String>,
}

fn from_manifest(product: &Product) -> Option<Found> {
    manifest_dirs().into_iter().find_map(|dir| {
        let bytes = fs::read(dir.join(format!("{}.json", product.id))).ok()?;
        let m: Manifest = serde_json::from_slice(&bytes).ok()?;
        let valid = m.schema == 1 && m.id == product.id && is_exe(&m.executable) && m.executable.is_file();
        valid.then(|| Found { path: m.executable, source: Source::Manifest, version: m.version, args: m.args })
    })
}

fn is_exe(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"))
}

/// Turns `"C:\x\app.exe",0` or `C:\x\app.exe` into a path.
fn clean(raw: &str) -> PathBuf {
    let s = raw.trim();
    let s = match s.rsplit_once(',') {
        Some((head, tail)) if tail.trim().parse::<i32>().is_ok() => head,
        _ => s,
    };
    PathBuf::from(s.trim().trim_matches('"'))
}

fn name_matches(entry_name: &str, hints: &AppHints) -> bool {
    let name = entry_name.trim().to_lowercase();
    hints.display_names.iter().any(|h| {
        let h = h.to_lowercase();
        name == h || name.starts_with(&format!("{h} "))
    })
}

fn known_exe(path: &Path, hints: &AppHints) -> bool {
    path.file_name()
        .and_then(|f| f.to_str())
        .is_some_and(|f| hints.exe_names.iter().any(|e| e.eq_ignore_ascii_case(f)))
}

fn from_installed(hints: &AppHints, installed: &[Installed]) -> Option<Found> {
    for entry in installed.iter().filter(|e| name_matches(&e.name, hints)) {
        let mut candidates = Vec::new();
        if let Some(icon) = &entry.icon {
            let icon = clean(icon);
            if known_exe(&icon, hints) {
                candidates.push(icon.clone());
            }
            if let Some(dir) = icon.parent() {
                candidates.extend(hints.exe_names.iter().map(|e| dir.join(e)));
            }
        }
        for dir in [&entry.location, &entry.uninstaller].into_iter().flatten() {
            let p = clean(dir);
            let dir = if is_exe(&p) { p.parent().map(Path::to_path_buf) } else { Some(p) };
            if let Some(dir) = dir {
                candidates.extend(hints.exe_names.iter().map(|e| dir.join(e)));
            }
        }
        if let Some(path) = candidates.into_iter().find(|p| p.is_file()) {
            return Some(Found { path, source: Source::Registry, version: entry.version.clone(), args: Vec::new() });
        }
    }
    None
}

fn from_folders(hints: &AppHints) -> Option<Found> {
    let roots: Vec<PathBuf> = [
        env_path("LOCALAPPDATA").map(|p| p.join("Programs")),
        env_path("LOCALAPPDATA"),
        env_path("ProgramFiles"),
        env_path("ProgramFiles(x86)"),
    ]
    .into_iter()
    .flatten()
    .collect();
    for root in &roots {
        for folder in hints.folders {
            for exe in hints.exe_names {
                let path = root.join(folder).join(exe);
                if path.is_file() {
                    return Some(Found { path, source: Source::Folder, version: None, args: Vec::new() });
                }
            }
        }
    }
    None
}

/// Looks for one product's app. `installed` is read once per scan and shared across products.
pub fn detect(product: &Product, installed: &[Installed]) -> Option<Found> {
    let hints = product.app.as_ref()?;
    from_manifest(product)
        .or_else(|| from_installed(hints, installed))
        .or_else(|| from_folders(hints))
}

#[cfg(windows)]
const UNINSTALL: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";

#[cfg(windows)]
fn uninstall_roots() -> Vec<winreg::RegKey> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY};
    use winreg::RegKey;
    let mut out = Vec::new();
    if let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(UNINSTALL, KEY_READ) {
        out.push(k);
    }
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    for view in [KEY_WOW64_64KEY, KEY_WOW64_32KEY] {
        if let Ok(k) = hklm.open_subkey_with_flags(UNINSTALL, KEY_READ | view) {
            out.push(k);
        }
    }
    out
}

/// Reads Windows' installed-apps list.
#[cfg(windows)]
pub fn installed_apps() -> Vec<Installed> {
    let mut out = Vec::new();
    for root in uninstall_roots() {
        for name in root.enum_keys().flatten() {
            let Ok(key) = root.open_subkey(&name) else { continue };
            let Ok(display) = key.get_value::<String, _>("DisplayName") else { continue };
            let get = |v: &str| key.get_value::<String, _>(v).ok().filter(|s| !s.trim().is_empty());
            out.push(Installed {
                name: display,
                version: get("DisplayVersion"),
                icon: get("DisplayIcon"),
                location: get("InstallLocation"),
                uninstaller: get("UninstallString"),
            });
        }
    }
    out
}

#[cfg(not(windows))]
pub fn installed_apps() -> Vec<Installed> {
    Vec::new()
}

/// A cheap summary of "what's installed": the uninstall-list entry names and the manifest folder's
/// files. When it changes, something was installed, removed or updated, and it is worth looking
/// again. Computing it is a registry key listing and a directory listing, no file contents.
pub fn fingerprint() -> u64 {
    let mut h = DefaultHasher::new();
    #[cfg(windows)]
    for root in uninstall_roots() {
        let mut names: Vec<String> = root.enum_keys().flatten().collect();
        names.sort();
        names.hash(&mut h);
    }
    for dir in manifest_dirs() {
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        let mut files: Vec<(String, u64)> = entries
            .flatten()
            .map(|e| {
                let modified = e
                    .metadata()
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs());
                (e.file_name().to_string_lossy().into_owned(), modified)
            })
            .collect();
        files.sort();
        files.hash(&mut h);
    }
    h.finish()
}

#[cfg(test)]
mod tests {
    use super::*;

    const HINTS: AppHints = AppHints {
        display_names: &["Vexa"],
        exe_names: &["Vexa.exe"],
        folders: &["Vexa"],
    };

    #[test]
    fn cleans_icon_paths() {
        assert_eq!(clean(r#""C:\a b\Vexa.exe",0"#), PathBuf::from(r"C:\a b\Vexa.exe"));
        assert_eq!(clean(r"D:\apps\Vexa\Vexa.exe,0"), PathBuf::from(r"D:\apps\Vexa\Vexa.exe"));
        assert_eq!(clean(r"C:\x\icon.ico"), PathBuf::from(r"C:\x\icon.ico"));
    }

    #[test]
    fn matches_display_names_with_versions_only() {
        assert!(name_matches("Vexa 0.91.0", &HINTS));
        assert!(name_matches("vexa", &HINTS));
        assert!(!name_matches("Vexacorp Tools", &HINTS));
    }

    #[test]
    fn accepts_only_known_executables() {
        assert!(known_exe(Path::new(r"C:\x\vexa.EXE"), &HINTS));
        assert!(!known_exe(Path::new(r"C:\x\Uninstall Vexa.exe"), &HINTS));
    }
}
