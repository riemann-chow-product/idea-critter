# IdeaCritter

[中文文档](./README.zh-CN.md)

A tiny desktop companion that turns fleeting thoughts into things that actually ship.

> Current version: **v0.0.5** · Built with Electron for macOS · [Download the latest release](https://github.com/riemann-chow-product/idea-critter/releases/latest)

## Features

- **Desktop pet** — A transparent, always-on-top companion you can drag around. Click it to open the panel. It lives in three scenes — **ground, air, and water** — and wanders between them on its own every few seconds. Where it may go depends on the Pokémon: water and ice types can swim, everyone can take to the air (flying types hover, the rest hop and flutter). Particles follow its type: electric sparks, fire embers, water bubbles, grass leaves, and more. The pet stays visible across Spaces and full-screen apps while IdeaCritter is running. It never steals your clicks: the window is click-through by default, and only accepts a click after you deliberately rest the pointer on the pet for a moment. Turn on **Quiet mode** from the panel or tray to park it completely.
- **Signature moves** — Every Pokémon casts its own move, picked from its real movepool (Pikachu gets 电击 / 十万伏特 / 打雷, Charizard gets 火花 / 喷射火焰 / 大字爆炎). Moves fire on what you actually do: capturing an idea is a small burst, dragging a card between columns is a mid-size one, and landing a card in **Shipped** sets off the big one.
- **Pokémon picker** — Browse the full Pokédex from PokeAPI, filter by generation, and search by English name or National Pokédex number. The first 151 also have Chinese names. Choose a partner and it appears on your desktop immediately.
- **One-key capture** — Press `Command/Ctrl + Shift + I` to open a tiny floating input from anywhere. Type an idea with optional `#tags`, press Enter, and it lands in the board without opening the main panel.
- **Idea board** — Three columns: **Backlog**, **In Progress**, and **Shipped**. Drag cards between columns or reorder them inside a column. Capture ideas with `#tags`, edit notes, set priority, and clear the demo cards. Cards can be deleted straight from the board, and every delete is undoable for six seconds.
- **Pet & board linkage** — Adding or moving a card makes the pet react. Switching partners keeps the scene: on the ground it stays on the ground, in the air it keeps its altitude, in the water it stays in the water.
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

Want to see the moves without launching Electron? Open `demo/move-demo.html` in a browser — it inlines the real `pet.js` and `pet.css`. Type an idea and click 收进想法池 to trigger the mini move, or use the tier buttons. Add `?shot=1&tier=ultimate` for a clean capture.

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
