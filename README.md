# Chess Study

Open [Chess Study](https://monkeymadnessgamevr.github.io/chess-study/) in a browser. To publish an update, test locally, commit the approved changes and push to `main`. The Deploy Chess Study workflow tests the production build and publishes it to the same URL.
A board-first offline chess practice and analysis app. Choose which side Stockfish plays, press Start game, and move the opposite color by click, tap or drag. Stockfish replies on its own. The board initially faces the side Stockfish plays; Flip board changes the view only and is remembered. Scroll below the board for controls, engine readouts, history, import/export and logs.

## Run locally
Use Node 22.12+ or Node 24 and npm. From this directory:
```sh
npm ci
npm run dev
```
Open the localhost URL Vite prints. For the installable offline version:
```sh
npm run build
npm run preview
```
Open http://localhost:4173/ and wait for **Ready for offline use** at the bottom of the page. Keep the same browser profile and origin. Use the browser's install command where supported. Development mode skips the offline cache. After dependency installation the build and server commands work without internet. Use localhost or HTTPS. Browser storage eviction or clearing site data requires another online visit. The offline cache is about 100 MB (one full engine plus the 2 MB lite engine). On Windows with a full C: drive, point the caches elsewhere first:
```powershell
$env:npm_config_cache = "F:/CodexTools/npm-cache"; $env:PLAYWRIGHT_BROWSERS_PATH = "F:/CodexTools/playwright-browsers"
```

## Engine and game
Stockfish.js 19.0.2 includes Stockfish 19 with embedded evaluation networks, always at full strength (Skill Level 20, no Elo limit). "Strongest available" uses the full multithreaded build when the page is cross-origin isolated, then the full single-threaded build, then the lite build if neither loads. You can also pick a build yourself. Static hosts such as GitHub Pages cannot send the isolation headers, so the service worker adds them; a first visit reloads once, before a game starts, to apply them. Threads (default up to 8) and Hash (default up to 128 MiB) apply to every preset. Five seconds per move is the default. Custom uses exactly one of time, depth or nodes, with a ten-minute watchdog for the latter two.

Chess.js validates both sides' moves and owns history. Checkmate, stalemate, insufficient material, threefold repetition and the fifty-move rule end the game automatically (the two claimable draws are claimed for you). Undo returns to your last decision. Importing FEN or PGN pauses play at that position; Play from position resumes it. Analyze position reports a best move without playing it, optionally with the top three lines. Positive scores favor White.

An updated deployment is downloaded in the background and takes over after every tab of the site has been closed.

## Verification
```sh
npm test
npm run build
npx playwright install chromium
npm run e2e
```
Run `npm run build` first: the browser tests serve dist/ at /chess/ without isolation headers and at /isolated/ with them. `E2E_BROWSER=firefox npm run e2e` (PowerShell: `$env:E2E_BROWSER="firefox"`) runs them in Playwright Firefox. On Windows the test runner can use an installed Microsoft Edge. It can also use PLAYWRIGHT_CHROMIUM_EXECUTABLE. Test and build files live under tests/, scripts/ and .github/workflows/.

## Free hosting
Push the project (including the lockfile) to main in a public GitHub repository. Under Settings → Pages choose GitHub Actions and run Deploy Chess Study. The workflow builds, tests and uploads dist/. The deployment URL appears in the github-pages environment. Relative paths support repository subdirectories. Other static hosts can serve the entire dist directory over HTTPS. Engine files are copied from npm during build.

## Troubleshooting
If loading fails, inspect Debugging and logs and copy the diagnostic report. Restart engine retries the preserved position. Reset stops work immediately. If caching fails, check browser storage quota, secure context, and whether all dist files are present. Reload online to retry installation. Large WASM files must be served as actual binary files. Log filters affect the on-screen view; downloads include the full bounded buffer.

## Licenses
See LICENSE and THIRD_PARTY_LICENSES.md for the GPL application and engine, board assets, and chess.js notices. No accounts, API keys, remote calculations or runtime CDNs are used.
