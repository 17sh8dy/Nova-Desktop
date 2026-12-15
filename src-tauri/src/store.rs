//! Where each app was found, remembered between launches.

use crate::detect::Source;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Registration {
    pub path: PathBuf,
    pub source: Source,
    pub version: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
}

#[derive(Default, Serialize, Deserialize)]
pub struct Store {
    /// The install fingerprint at the last scan; `None` until the first scan finishes.
    pub fingerprint: Option<u64>,
    /// Keyed by Nova Product ID.
    pub apps: BTreeMap<String, Registration>,
}

impl Store {
    pub fn load(file: &Path) -> Store {
        fs::read(file)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, file: &Path) {
        if let Some(dir) = file.parent() {
            let _ = fs::create_dir_all(dir);
        }
        if let Ok(json) = serde_json::to_vec_pretty(self) {
            // Write then rename, so a crash mid-write never leaves a broken file.
            let tmp: PathBuf = file.with_extension("json.tmp");
            if fs::write(&tmp, json).is_ok() {
                let _ = fs::rename(&tmp, file);
            }
        }
    }
}
