mod apps;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, RwLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

/// Rescans asked for within this window of the last one are skipped. Scans are triggered by
/// events (startup, window focus), never by a timer, so the app does no work while idle.
const RESCAN_COOLDOWN: Duration = Duration::from_secs(30);

#[derive(Default)]
struct Catalog {
    apps: RwLock<Vec<apps::App>>,
    scanning: AtomicBool,
    last_scan: Mutex<Option<Instant>>,
}

fn cache_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join("apps.json"))
}

/// Rescans on a background thread and pushes the new list to the window only if it changed.
fn spawn_scan(app: AppHandle, force: bool) {
    let catalog = app.state::<Catalog>();
    {
        let mut last = catalog.last_scan.lock().unwrap();
        if !force && last.is_some_and(|t| t.elapsed() < RESCAN_COOLDOWN) {
            return;
        }
        if catalog.scanning.swap(true, Ordering::AcqRel) {
            return;
        }
        *last = Some(Instant::now());
    }
    let worker = app.clone();
    let spawned = std::thread::Builder::new()
        .name("nova-app-scan".into())
        .spawn(move || {
            let fresh = apps::scan();
            let app = worker;
            let catalog = app.state::<Catalog>();
            let changed = {
                let mut current = catalog.apps.write().unwrap();
                let changed = *current != fresh;
                if changed {
                    *current = fresh.clone();
                }
                changed
            };
            catalog.scanning.store(false, Ordering::Release);
            if changed {
                if let Some(file) = cache_file(&app) {
                    apps::save_cache(&file, &fresh);
                }
                let _ = app.emit("apps-updated", fresh);
            }
        });
    if spawned.is_err() {
        app.state::<Catalog>().scanning.store(false, Ordering::Release);
    }
}

#[tauri::command]
fn list_apps(catalog: State<'_, Catalog>) -> Vec<apps::App> {
    catalog.apps.read().unwrap().clone()
}

#[tauri::command]
fn rescan(app: AppHandle) {
    spawn_scan(app, false);
}

/// Launches only paths that came from our own scan, never an arbitrary path from the page.
#[tauri::command]
async fn launch_app(path: String, catalog: State<'_, Catalog>) -> Result<(), String> {
    let known = catalog.apps.read().unwrap().iter().any(|a| a.path == path);
    if !known {
        return Err("That app is no longer installed".into());
    }
    tauri::async_runtime::spawn_blocking(move || apps::launch(&path))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Catalog::default())
        .setup(|app| {
            let handle = app.handle().clone();
            // Show last session's list immediately, then refresh it in the background.
            if let Some(file) = cache_file(&handle) {
                *app.state::<Catalog>().apps.write().unwrap() = apps::load_cache(&file);
            }
            spawn_scan(handle, true);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![list_apps, rescan, launch_app])
        .run(tauri::generate_context!())
        .expect("error while running Nova Desktop");
}
