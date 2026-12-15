# Nova Desktop

Find and launch your apps, fast. A quiet, keyboard-first launcher for Windows, part of the Nova family.

Built with **Tauri 2 + React + TypeScript + Rust**.

## Status

0.1, the basics:

- A clean window with **NOVA** at the top, a search box and your apps.
- Apps come from the Start Menu (per-user and all-users shortcuts).
- Type to filter (prefix, word-start and initials matching: `vsc` finds Visual Studio Code). Apps you open often rank higher.
- `↑` `↓` `PgUp` `PgDn` to move, `Enter` to open, `Esc` to clear.

## How it stays light

- **No polling.** The app list is scanned once at startup on a background thread, and again when the window regains focus, at most once every 30 seconds. While idle it does nothing.
- **Instant start.** The last scan is cached to disk and shown immediately; the fresh scan replaces it only if something changed.
- **Safe launching.** The window can only launch paths that came from the app's own scan, opened through the Windows shell exactly as a double-click would.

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

The app is at `src-tauri/target/release/nova-desktop.exe`, the installer under `src-tauri/target/release/bundle/nsis/`.

## Layout

| Path | What it is |
| --- | --- |
| `src/App.tsx` | The window: header, search, list, keyboard handling |
| `src/search.ts` | Ranking |
| `src-tauri/src/apps.rs` | Start Menu scan, disk cache, launching |
| `src-tauri/src/lib.rs` | Commands, background scan, throttling |
