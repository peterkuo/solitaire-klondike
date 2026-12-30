# Klondike Solitaire · 300 Deals

**Live URL (pending GitHub Pages deployment):** https://peterkuo.github.io/solitaire-klondike/

A quiet, ad-free classic **Klondike Solitaire** that opens straight to a playable table — no subscriptions, no daily-quest popups, no login, and no clutter.

## Highlights

- **Draw 1 & Draw 3 modes** — switch instantly; your previous game stays on the Undo stack.
- **Guaranteed solvable deals** — 300 solver-verified deals (150 Draw 1 + 150 Draw 3), each mathematically replayed from initial deal to 52/52 victory. Toggle off anytime for fresh random shuffles.
- **Unlimited Undo & Forward** — full state stack (`Z` / `Y` or `Ctrl/⌘+Z`), saved automatically across refreshes.
- **Fluid tap-to-move & pointer drag** — tap any playable card to send it to its best legal spot (foundation first, then best tableau stack), or drag single cards and runs smoothly on mouse and touch.
- **Smart Hint & Auto-Finish** — calm highlight hints (`H`) and rhythmic card cascade (`A` / Finish button) once the board is ready to complete.
- **Shareable deals with QR code** — share an exact deal link (`?deal=<seed>&draw=1|3`) via link, summary text, or built-in offline SVG QR code.
- **Eye-friendly design** — pure inline SVG minimalist playing cards, classic 2-color or colorblind-friendly 4-color suits, and 4 felt themes (Pine, Linen, Navy, Night).
- **Local stats & backup** — tracks games played, wins, win rate, best score, best time, and streak in `localStorage`, with one-click JSON export and import.
- **Silent by default** — optional subtle synthesized card sound toggle in Help/Settings.
- **18 languages** — automatic primary-language detection with instant switcher, including RTL support for Arabic.
- **Works offline** — Service Worker caching plus a single downloadable standalone HTML file (`Ctrl+S` / `⌘S` or inside Help).

## Keyboard Shortcuts

- `Space` — Draw / recycle stock
- `Z` / `Ctrl+Z` / `⌘+Z` — Undo
- `Y` / `Ctrl+Y` / `Ctrl+Shift+Z` — Forward
- `H` — Hint
- `A` — Auto-finish (when ready)
- `Ctrl+S` / `⌘+S` — Download offline HTML

## Privacy & Analytics

All game state, preferences, and statistics remain strictly inside your browser's `localStorage`. On the official public GitHub Pages URL (`https://peterkuo.github.io/solitaire-klondike/`), a single anonymous page view is sent to GoatCounter (`https://taione.goatcounter.com/count`) using the fixed path `/solitaire-klondike/` with no URL parameters, game data, or cookies. Local previews, offline HTML downloads, and other origins send nothing.

## Author & License

Created under the pen name **TaiOne** (sounds like Taiwan). If these little tools make your day a bit easier, I hope they'll bring Taiwan a little closer to your heart.

Licensed under the [MIT License](LICENSE). Bundled `@paulmillr/qr` 0.3.0 is also MIT-licensed (see `docs/RIGHTS.md`).

## Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Public directory: https://peterkuo.github.io/webApps/
