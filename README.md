# IdeaCritter

[中文文档](./README.zh-CN.md)

A tiny desktop companion that turns fleeting thoughts into things that actually ship.

> Current version: **v0.0.2** · Built with Electron for macOS · [Download the latest release](https://github.com/riemann-chow-product/idea-critter/releases/latest)

## Features

- **Desktop pet** — A transparent, always-on-top companion you can drag around. Click it to open the panel. It can idle, walk, run, and swim; each mode has its own rhythm, and the particle trail changes with the selected Pokémon's type (electric sparks, fire embers, water bubbles, grass leaves, and more). The pet stays visible across Spaces and full-screen apps while IdeaCritter is running.
- **Pokémon picker** — Browse the full Pokédex from PokeAPI, filter by generation, and search by English name or National Pokédex number. The first 151 also have Chinese names. Choose a partner and it appears on your desktop immediately.
- **One-key capture** — Press `Command/Ctrl + Shift + I` to open a tiny floating input from anywhere. Type an idea with optional `#tags`, press Enter, and it lands in the board without opening the main panel.
- **Idea board** — Three columns: **Backlog**, **In Progress**, and **Shipped**. Drag cards between columns or reorder them inside a column. Capture ideas with `#tags`, edit notes, set priority, and clear the demo cards.
- **Pet & board linkage** — Adding or moving a card makes the pet say something. You can also change its movement mode directly from the panel.
- **Local-first storage** — Cards live in the app's local storage; pet settings live in `settings.json`. Nothing is uploaded.

## Getting started

```bash
npm install
npm start
```

Development mode with DevTools:

```bash
npm run dev
```

Build a macOS app:

```bash
npm run dist:mac
```

Build output goes to `dist/`.

## How to use

- Click the pet: open the IdeaCritter panel.
- Drag the pet: move it anywhere on screen.
- Press `⌘⇧I` (or `Ctrl+Shift+I` on non-macOS): open the quick capture box, type `#tag` to add tags, and press Enter to save. Esc closes it.
- Top input in the panel: press Enter or click **Capture idea**; use `#tag` to add tags.
- Drag a card: move it between the three stages or reorder it.
- Click a card: edit its title, note, tags, priority, and status.
- Click the pet chip in the top-right: open the Pokédex and change partners.
- Menu bar tray icon: open the panel, change pet mode, change partner, reset position, or quit.

If macOS says the app is from an unidentified developer, right-click the app and choose **Open** the first time.

## Project structure

```text
src/main/        Electron main process and preload
src/renderer/    Board window and pet window (HTML / CSS / JS)
assets/          App icon and ICNS bundle
```

## Notes

The Pokédex list comes from PokeAPI and needs network access on first load. When offline, IdeaCritter falls back to the first generation and uses a built-in pixel placeholder if sprites cannot be fetched.

## License

MIT © riemann-chow-product
