# Nova Desktop

Every Nova product in one place. A calm desktop home for the Nova family.

Built with **Tauri 2 + React + TypeScript + Rust**.

## Status

0.2:

- **NOVA** at the top left. Its arrow opens a menu with **Settings** (empty for now) and **Give Feedback**, which opens Nova.Review.
- A magnifying glass at the top right expands into a search bar. You can also just start typing.
- The account button at the far right opens the Nova Account panel, with a quiet note that Nova Accounts are still in development.
- Glass cards, all the same size, for each available Nova product: Atlas, Vexa, NovaCut, Replay.GG, Nova.Review and Nova.Help. A card opens the product's site.

## How it stays light

- Nothing runs in the background and nothing animates while idle. The coloured backdrop is static.
- Transitions are short (140 to 220 ms) and switch off entirely when Windows asks for reduced motion.
- The window can only open the Nova links listed in `src-tauri/src/lib.rs`, through the Windows shell.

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
| `src/App.tsx` | The window: header, menu, search, account panel, cards, settings |
| `src/products.ts` | The Nova product list and search |
| `src/icons.tsx` | Line icons |
| `src/brand/` | Product marks, from the Nova site |
| `src-tauri/src/lib.rs` | The `open_link` command and its allowlist |
