# Nova Desktop

Every Nova product in one place. A calm desktop home for the Nova family.

Built with **Tauri 2 + React + TypeScript + Rust**.

## What it does

- **NOVA** at the top left. Its arrow opens **Settings** (appearance and wallpaper) and **Give Feedback** (Nova.Review).
- A magnifying glass that expands into search. You can also just start typing.
- **F11** switches full screen on and off. The version number is in the bottom right corner.
- The account button opens the Nova Account panel, with a quiet note that Nova Accounts are still in development.
- Equal-size glass cards for every Nova product: Atlas, Vexa, NovaCut, Replay.GG, Nova.Review, Nova.Help, NovaLegal and the Nova site.

### Open App and Visit Website

A product can have a desktop app, a website, or both.

- Clicking a card opens the app when Nova has found it, otherwise the website.
- Products with both have a **⋯** menu: **Open App**, **Visit Website** and **App Location…**.

### Finding apps

Every product has a permanent **Nova Product ID** (`nova.cut`, `nova.vexa`, ...). Nova Desktop looks
for each app in its install manifest, then in Windows' installed-apps list, then in a few standard
install folders. It never crawls a drive. See [docs/PRODUCT-MANIFEST.md](docs/PRODUCT-MANIFEST.md)
for the IDs, the manifest format, and the lookup order.

Each app shows one of three tags, and Nova never says an app isn't installed:

| Tag | Meaning |
| --- | --- |
| **Detected** | Application location confirmed. |
| **Not detected** | Nova couldn't locate the application. It might still be installed. |
| **Unavailable** | Previously registered application is no longer accessible. |

Clicking a tag shows where the app is and how Nova knows. There you can **Choose .exe…** to point
Nova at it yourself, **Look again**, or remove a saved location.

## How it stays light

- Nova looks for apps on first launch, then only when Windows' installed-apps list or the Nova
  manifest folder changes. It checks that when the window regains focus, at most every 10 seconds,
  and the check is one registry listing. Nothing runs on a timer, and the app uses no CPU while idle.
- Found locations are saved in `%APPDATA%\dev.nova.desktop\products.json`, so the cards are right
  the moment the window opens.
- Transitions are short (140 to 220 ms) and switch off when Windows asks for reduced motion.
- The window names a product, never a path, when it opens an app, and can only open the Nova
  websites in `src-tauri/src/catalog.rs`.

## Develop

Needs Node 20+ and a Rust toolchain ([Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)).

```powershell
npm install
npm run tauri dev
```

Build an installer:

```powershell
npm run tauri build
```

Rust tests: `cargo test` in `src-tauri`.

## Layout

| Path | What it is |
| --- | --- |
| `src/App.tsx` | The window: header, menu, search, account panel, cards, settings |
| `src/ProductCard.tsx` | A product card, its ⋯ menu and status tag |
| `src/AppDialog.tsx` | The app location dialog |
| `src/products.ts` | Product types, status wording, search |
| `src-tauri/src/catalog.rs` | The Nova products, their IDs, websites and how to recognise their apps |
| `src-tauri/src/detect.rs` | Manifest, installed-apps list and folder lookups |
| `src-tauri/src/store.rs` | Saved app locations |
| `src-tauri/src/lib.rs` | Commands and the change-triggered check |
| `docs/PRODUCT-MANIFEST.md` | Nova Product IDs and the install manifest spec |
