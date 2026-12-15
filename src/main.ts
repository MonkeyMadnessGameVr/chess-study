import "./style.css";
import { el, clearSelection } from "./board";
import * as play from "./game";
import { prefs, presets, set, save, limits, type Pref } from "./preferences";
import {
  levels,
  logs,
  errorLogs,
  clearLogs,
  context,
  detail,
  log,
  setVerbose,
} from "./log";
import { threaded } from "./engine";
import { colorName, opposite } from "./rules";
const input = (id: string) => el<HTMLInputElement>(id);
const caps = {
  wasm: typeof WebAssembly !== "undefined",
  worker: typeof Worker !== "undefined",
  sharedArrayBuffer: typeof SharedArrayBuffer !== "undefined",
  isolated: crossOriginIsolated,
  logicalProcessors: navigator.hardwareConcurrency,
};
log("INFO", "app", "Initialized", { version: "1.0.0", ...caps });
function toast(message: string) {
  el("toast").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el("toast").textContent = "";
  }, 2600);
}
let toastTimer = 0;
function click(id: string, action: () => unknown) {
  el(id).onclick = () => {
    try {
      action();
    } catch (e) {
      log("ERROR", "ui", id, detail(e));
      toast(String(e));
    }
  };
}
function options(id: string, items: string[]) {
  for (const item of items)
    el<HTMLSelectElement>(id).add(new Option(item, item));
}
options("preset", [...Object.keys(presets), "Custom"]);
options("level", ["All", ...levels]);
for (const [key, title] of Object.entries({
  coords: "Coordinate labels",
  dots: "Legal move indicators",
  last: "Last move highlight",
  check: "Check highlight",
  queen: "Auto-Queen",
  sound: "Move sounds",
})) {
  const label = document.createElement("label"),
    box = document.createElement("input");
  box.type = "checkbox";
  box.id = key;
  label.append(box, " " + title);
  el("toggles").append(label);
}
function sync() {
  for (const key of Object.keys(prefs) as Pref[]) {
    if (key === "flip") continue;
    const field = input(key),
      value = prefs[key];
    if (typeof value === "boolean") field.checked = value;
    else field.value = String(value);
    if (limits[key]) {
      field.min = String(limits[key][0]);
      field.max = String(limits[key][1]);
    }
  }
  el("custom").hidden = prefs.preset !== "Custom";
  document
    .querySelectorAll<HTMLElement>("[data-limit]")
    .forEach((label) => (label.hidden = label.dataset.limit !== prefs.mode));
  setVerbose(prefs.verbose);
}
for (const key of Object.keys(prefs) as Pref[]) {
  if (key === "flip") continue;
  input(key).onchange = () => {
    const field = input(key);
    set(
      key,
      typeof prefs[key] === "boolean"
        ? field.checked
        : typeof prefs[key] === "number"
          ? field.valueAsNumber
          : field.value,
    );
    save();
    sync();
    log("INFO", "settings", "Preference changed", { key, value: prefs[key] });
    if (key === "side") play.updateSide();
    if (key === "sound") play.unlockSound();
    if (key === "build") void cacheEngine();
    play.render();
  };
}
click("resultRestart", () => play.reset(true));
click("resultClose", play.dismissResult);
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!el("promotion").contains(e.target as Node)) play.cancelPromotion();
  },
  true,
);
click("start", () => {
  play.unlockSound();
  play.reset(true);
});
click("reset", () => play.reset());
click("restart", () => {
  log("INFO", "game", "Restart requested");
  play.reset(true);
});
click("flip", () => {
  prefs.flip = !prefs.flip;
  save();
  play.flip();
});
click("undo", play.undo);
click("recover", play.recover);
click("resume", () => {
  play.unlockSound();
  play.resume();
});
click("analyze", play.analyze);
for (const id of ["fen", "pgn"])
  click(id, () => {
    try {
      play.imported(input("notation").value, id === "pgn");
      el("analysisMessage").textContent =
        "Position imported. Select Analyze position or Play from position.";
    } catch (e) {
      el("analysisMessage").textContent = String(e);
      log("WARNING", "import", "Rejected input", detail(e));
    }
  });
let revision = "development";
function report() {
  const { game, engine } = play;
  return {
    application: "Chess Study",
    version: "1.0.0",
    revision,
    browser: navigator.userAgent,
    platform: navigator.platform,
    capabilities: caps,
    engine: {
      version: engine.version,
      build: engine.build,
      status: engine.status,
      generation: engine.generation,
      options: [...engine.options.values()],
    },
    settings: prefs,
    ...context,
    state: play.state,
    ai: colorName(play.ai),
    manual: colorName(opposite(play.ai)),
    turn: colorName(game.turn()),
    orientation: colorName(play.orientation()),
    fen: game.fen(),
    pgn: game.pgn(),
    uci: game.history({ verbose: true }).map((m) => m.lan),
    lastPosition: engine.lastPosition,
    lastSearchCommand: engine.lastGo,
    lastEngineMove: engine.lastMove,
    recentUci: engine.recent,
    logs,
    errors: errors(),
    offline: el("offline").textContent,
  };
}
const errors = () => errorLogs;
const serialize = (data: unknown) => JSON.stringify(data, null, 2);
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast("Copied to clipboard");
  } catch {
    const field = input("notation");
    el("analysisMessage").closest("details")!.open = true;
    field.value = value;
    field.focus();
    field.select();
    toast("Text selected for manual copy");
  }
}
document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach(
  (b) =>
    (b.onclick = () => {
      const values: Record<string, () => string> = {
        fen: () => play.game.fen(),
        pgn: () => play.game.pgn(),
        all: () => serialize(logs),
        errors: () => serialize(errors()),
        report: () => serialize(report()),
      };
      void copy(values[b.dataset.copy!]());
    }),
);
click("copyBest", () => copy(play.best));
function download(name: string, value: string) {
  const url = URL.createObjectURL(new Blob([value], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
click("download", () => download("chess-study-logs.json", serialize(logs)));
click("export", () => download("chess-study.pgn", play.game.pgn()));
click("clear", () => {
  clearLogs();
  showLogs();
});
function showLogs() {
  if (!el<HTMLDetailsElement>("debug").open) return;
  const filtered = logs.filter(
    (l) =>
      (input("level").value === "All" || l.level === input("level").value) &&
      l.category.includes(input("category").value) &&
      (!input("sessionFilter").value ||
        String(l.session) === input("sessionFilter").value) &&
      (!input("searchFilter").value ||
        String(l.search) === input("searchFilter").value) &&
      JSON.stringify(l)
        .toLowerCase()
        .includes(input("query").value.toLowerCase()),
  );
  const text =
    filtered
      .slice(-100)
      .map((l) => JSON.stringify(l))
      .join("\n") || "No matching events";
  // Leave the node alone when nothing changed so a text selection survives.
  if (el("logview").textContent !== text) el("logview").textContent = text;
}
el("debug").ontoggle = showLogs;
el("debug").oninput = showLogs;
setInterval(showLogs, 750);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    clearSelection();
    play.cancelPromotion();
  }
});
sync();
play.render();
// The service worker adds the cross-origin isolation headers that static hosts
// cannot set, which unlocks multithreaded Stockfish. A first visit needs one
// reload for them to apply.
function reloadForThreads() {
  const flag = "chess-study.isolation-reload";
  try {
    if (crossOriginIsolated) {
      sessionStorage.removeItem(flag);
      return false;
    }
    const untouched =
      !play.active &&
      !play.game.history().length &&
      play.state === "Ready to start" &&
      !input("notation").value;
    if (!untouched || sessionStorage.getItem(flag)) return false;
    sessionStorage.setItem(flag, "1");
  } catch {
    return false;
  }
  location.reload();
  return true;
}
let registration: ServiceWorkerRegistration | undefined;
async function cacheEngine() {
  const worker = registration?.active;
  if (!worker) return;
  try {
    el("offline").textContent = "Preparing offline files…";
    const status = () =>
      new Promise<{ name: string; complete: boolean }>((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(
          () => reject(Error("Cache verification timed out")),
          30000,
        );
        channel.port1.onmessage = (e) => {
          clearTimeout(timer);
          channel.port1.close();
          resolve(e.data);
        };
        worker.postMessage("status", [channel.port2]);
      });
    const { name, complete } = await status();
    if (!complete) throw Error("Required files missing");
    const build =
      prefs.build === "lite"
        ? "stockfish-19-lite-single"
        : prefs.build === "single" || !threaded
          ? "stockfish-19-single"
          : "stockfish-19";
    const cache = await caches.open(name);
    for (const type of [".js", ".wasm"]) {
      const url = new URL("./engine/" + build + type, document.baseURI).href;
      if (!(await cache.match(url)))
        await cache.add(new Request(url, { cache: "reload" }));
    }
    revision = name.split(":").pop()!;
    el("offline").textContent = registration?.waiting
      ? "Ready for offline use · update applies after all tabs close"
      : "Ready for offline use";
    log("INFO", "offline", "Ready", { build, revision });
  } catch (e) {
    el("offline").textContent = "Offline files unavailable";
    log("ERROR", "offline", "Cache initialization failed", detail(e));
  }
}
async function offline() {
  if (import.meta.env.DEV) {
    el("offline").textContent =
      "Development mode · offline cache available in production";
    return;
  }
  try {
    const reg = await navigator.serviceWorker.register("./sw.js");
    const failed = new Promise<never>((_, reject) => {
      const worker = reg.active ? null : (reg.installing ?? reg.waiting);
      worker?.addEventListener("statechange", () => {
        if (worker.state === "redundant")
          reject(Error("Offline cache installation failed"));
      });
    });
    registration = await Promise.race([navigator.serviceWorker.ready, failed]);
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", resolve, {
          once: true,
        });
        setTimeout(resolve, 3000);
      });
    if (navigator.serviceWorker.controller && reloadForThreads()) return;
    await cacheEngine();
  } catch (e) {
    el("offline").textContent = "Offline files unavailable";
    log("ERROR", "offline", "Cache initialization failed", detail(e));
  }
}
void offline();
