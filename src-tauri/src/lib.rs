mod catalog;
mod detect;
mod fullscreen;
mod shell;
mod store;

use detect::Source;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use store::{Registration, Store};
use tauri::{AppHandle, Emitter, Manager, State};

/// A focus-triggered check asked for within this long of the last one is skipped.
const CHECK_COOLDOWN: Duration = Duration::from_secs(10);

#[derive(Default)]
struct Hub {
    store: Mutex<Store>,
    file: Mutex<Option<PathBuf>>,
    busy: AtomicBool,
    last_check: Mutex<Option<Instant>>,
}

impl Hub {
    fn save(&self) {
        if let Some(file) = self.file.lock().unwrap().as_ref() {
            self.store.lock().unwrap().save(file);
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProductView {
    id: &'static str,
    name: &'static str,
    category: &'static str,
    description: &'static str,
    website: Option<&'static str>,
    has_app: bool,
    /// "detected", "not_detected" or "unavailable"; absent for website-only products.
    status: Option<&'static str>,
    path: Option<String>,
    source: Option<Source>,
    version: Option<String>,
}

fn views(store: &Store) -> Vec<ProductView> {
    catalog::PRODUCTS
        .iter()
        .map(|p| {
            let reg = store.apps.get(p.id);
            let status = p.app.as_ref().map(|_| match reg {
                Some(r) if r.path.is_file() => "detected",
                Some(_) => "unavailable",
                None => "not_detected",
            });
            ProductView {
                id: p.id,
                name: p.name,
                category: p.category,
                description: p.description,
                website: p.website,
                has_app: p.app.is_some(),
                status,
                path: reg.map(|r| r.path.to_string_lossy().into_owned()),
                source: reg.map(|r| r.source),
                version: reg.and_then(|r| r.version.clone()),
            }
        })
        .collect()
}

fn publish(app: &AppHandle) {
    let hub = app.state::<Hub>();
    let list = views(&hub.store.lock().unwrap());
    let _ = app.emit("products-updated", list);
}

/// Checks saved locations and, when something was installed or removed since the last look (or
/// `force` is set, or this is the first run), looks for the apps again. Runs on its own thread
/// and finishes in milliseconds; nothing runs between checks.
fn check(app: AppHandle, force: bool) {
    let hub = app.state::<Hub>();
    {
        let mut last = hub.last_check.lock().unwrap();
        if !force && last.is_some_and(|t| t.elapsed() < CHECK_COOLDOWN) {
            return;
        }
        if hub.busy.swap(true, Ordering::AcqRel) {
            return;
        }
        *last = Some(Instant::now());
    }
    let worker = app.clone();
    let spawned = std::thread::Builder::new().name("nova-detect".into()).spawn(move || {
        let app = worker;
        let hub = app.state::<Hub>();
        let fingerprint = detect::fingerprint();
        let (scan_all, missing): (bool, Vec<&'static str>) = {
            let store = hub.store.lock().unwrap();
            let scan_all = force || store.fingerprint != Some(fingerprint);
            let missing = catalog::PRODUCTS
                .iter()
                .filter(|p| p.app.is_some())
                .filter(|p| store.apps.get(p.id).is_some_and(|r| !r.path.is_file()))
                .map(|p| p.id)
                .collect();
            (scan_all, missing)
        };

        let mut changed = false;
        if scan_all || !missing.is_empty() {
            let installed = detect::installed_apps();
            let mut store = hub.store.lock().unwrap();
            for product in catalog::PRODUCTS.iter().filter(|p| p.app.is_some()) {
                let current = store.apps.get(product.id);
                // A location the person chose stays theirs while it still works.
                let keep_manual = current.is_some_and(|r| r.source == Source::Manual && r.path.is_file());
                let wanted = scan_all || missing.contains(&product.id);
                if keep_manual || !wanted {
                    continue;
                }
                if let Some(found) = detect::detect(product, &installed) {
                    let reg = Registration { path: found.path, source: found.source, version: found.version, args: found.args };
                    let same = current.is_some_and(|r| r.path == reg.path && r.version == reg.version && r.source == reg.source);
                    if !same {
                        store.apps.insert(product.id.to_string(), reg);
                        changed = true;
                    }
                }
                // Not found: keep any old registration so the card says "Unavailable" rather than
                // forgetting it, and never record that the app is absent.
            }
            if store.fingerprint != Some(fingerprint) {
                store.fingerprint = Some(fingerprint);
                changed = true;
            }
        }
        hub.busy.store(false, Ordering::Release);
        if changed {
            hub.save();
        }
        // Always publish: a saved path may have appeared or vanished even with no new scan.
        publish(&app);
    });
    if spawned.is_err() {
        hub.busy.store(false, Ordering::Release);
    }
}

#[tauri::command]
fn get_products(hub: State<'_, Hub>) -> Vec<ProductView> {
    views(&hub.store.lock().unwrap())
}

#[tauri::command]
fn refresh(app: AppHandle, force: bool) {
    check(app, force);
}

#[tauri::command]
async fn open_link(url: String) -> Result<(), String> {
    if !catalog::is_allowed_link(&url) {
        return Err("That link isn't one Nova Desktop opens".into());
    }
    tauri::async_runtime::spawn_blocking(move || shell::open(&url, None, None))
        .await
        .map_err(|e| e.to_string())?
}

/// Opens a product's app from its saved location; the page names a product, never a path.
#[tauri::command]
async fn launch_app(app: AppHandle, id: String) -> Result<(), String> {
    let product = catalog::find(&id).ok_or("Unknown product")?;
    let reg = app.state::<Hub>().store.lock().unwrap().apps.get(product.id).cloned();
    let Some(reg) = reg.filter(|r| r.path.is_file()) else {
        publish(&app);
        return Err(format!("Nova can't reach {} at its saved location.", product.name));
    };
    tauri::async_runtime::spawn_blocking(move || {
        let params = shell::join_args(&reg.args);
        shell::open(&reg.path.to_string_lossy(), Some(&params), reg.path.parent())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Saves a location the person chose for a product's app.
#[tauri::command]
fn set_app_path(app: AppHandle, id: String, path: String) -> Result<Vec<ProductView>, String> {
    let product = catalog::find(&id).filter(|p| p.app.is_some()).ok_or("This product has no desktop app")?;
    let path = PathBuf::from(path);
    let is_exe = path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    if !is_exe || !Path::new(&path).is_file() {
        return Err("Choose the app's .exe file.".into());
    }
    let hub = app.state::<Hub>();
    hub.store.lock().unwrap().apps.insert(
        product.id.to_string(),
        Registration { path, source: Source::Manual, version: None, args: Vec::new() },
    );
    hub.save();
    publish(&app);
    let list = views(&hub.store.lock().unwrap());
    Ok(list)
}

/// Drops a saved location, then looks for the app again.
#[tauri::command]
fn forget_app(app: AppHandle, id: String) -> Vec<ProductView> {
    let hub = app.state::<Hub>();
    hub.store.lock().unwrap().apps.remove(&id);
    hub.save();
    check(app.clone(), true);
    let list = views(&hub.store.lock().unwrap());
    list
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Hub::default())
        .setup(|app| {
            let hub = app.state::<Hub>();
            if let Ok(dir) = app.path().app_config_dir() {
                let file = dir.join("products.json");
                *hub.store.lock().unwrap() = Store::load(&file);
                *hub.file.lock().unwrap() = Some(file);
            }
            check(app.handle().clone(), false);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_products,
            refresh,
            open_link,
            launch_app,
            set_app_path,
            forget_app,
            fullscreen::toggle_fullscreen
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nova Desktop");
}
