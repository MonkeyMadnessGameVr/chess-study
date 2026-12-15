# Development status

Last updated: 2026-12-14.

## Overview
Free, static, offline-capable chess site. Stockfish plays the chosen side automatically; the
user moves the other side. No backend, accounts or API keys.

## Architecture
| File | Role |
|---|---|
| `src/game.ts` | Game state machine, turn loop, search orchestration, stats and history rendering |
| `src/engine.ts` | UCI over a Web Worker, build selection and fallback |
| `src/board.ts` | Chessground wrapper, coordinates, keyboard cursor, promotion picker |
| `src/rules.ts` | chess.js helpers: move validation, results, FEN validation, UCI/SAN |
| `src/preferences.ts`, `src/log.ts`, `src/main.ts` | Settings, bounded logs, UI wiring, offline setup |
| `scripts/assets.mjs` | Copies engines, pieces, licenses and source into `public/` |
| `scripts/offline.mjs`, `scripts/sw.template.js` | Generate `dist/sw.js` |
| `.github/workflows/pages.yml` | Test, build and deploy to GitHub Pages |

Versions (exact): chessground 10.1.1, chess.js 1.4.0, stockfish 19.0.2, vite 8.4.3,
typescript 7.0.2, vitest 5.1.2, @playwright/test 1.66.0. Node 22.19 locally, 24 in CI.

## Implementation decisions
- `context.session` / `pending` tokens discard stale results. Reset/undo terminate the worker
  only when a search or load is running; an idle worker and its hash table are kept.
- `setoption` is sent only when a value changes (re-sending Hash clears the table).
- The service worker adds COOP/COEP so static hosts get threads. The page reloads once on a
  first visit, only before a game has started.
- The service worker precaches the small files; the page then caches the one full engine it
  will use. Updates wait until all tabs close and re-download any engine already cached.
- The board faces Stockfish's side by default (Codex's choice, kept). Flip is remembered.
- Claimable draws (threefold, fifty-move) end the game automatically.

## Status
Every feature in the takeover specification is implemented. Not verified: see below.

## Test results (2026-12-14, Windows 11)
- Unit: 30/30 passed.
- E2E, Edge (Chromium): 15/15 passed.
- E2E, Playwright Firefox: 14 passed, 1 skipped (touch drag needs Chromium DevTools).
- Offline: covered by `tests/offline.spec.ts` (reload with network off, pieces load, engine
  plays, reset/restart, lite build).
- Manual scripts: four full games ended in checkmate with the board matching chess.js after
  every move; a simulated new deployment kept the engine available offline.
- Production build: succeeds.

## Not verified
- Physical ChromeOS hardware and managed Chromebook policies.
- Real phones or tablets, Safari/iOS, installing as a PWA.
- Browser zoom itself (window resizing is tested).

## Known limitations
- About 100 MB download on first visit. Pressing Start while the offline copy is still
  downloading can fetch the engine twice.
- GitHub Pages has a soft limit of 100 GB bandwidth a month, roughly 1,000 new visitors.
- Phones with little memory may fail to run the full engine; "Lite" is selectable.

## Public deployment
Live at https://monkeymadnessgamevr.github.io/chess-study/ from the public repository
https://github.com/MonkeyMadnessGameVr/chess-study. Pushing to main triggers the Pages workflow.
The production build, 30 unit tests and 15 browser tests passed locally and the Pages workflow succeeded.
A fresh signed-out Chromium session on the public HTTPS site cached all twelve piece graphics,
reloaded offline, played both colors with clicks and dragging, reset, displayed logs and ran
the full threaded and lightweight single-threaded engines. The browser test used fourfold
CPU throttling and two emulated logical processors. No uncaught page exceptions occurred.
