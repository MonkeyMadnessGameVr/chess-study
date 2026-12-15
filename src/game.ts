import { Chess, type Color, type Square } from "chess.js";
import { Engine, maxThreads, type Info } from "./engine";
import { clearSelection, draw, el, promotion } from "./board";
import { budget, prefs } from "./preferences";
import {
  colorName,
  legalMove,
  opposite,
  position,
  result,
  sanLine,
  validatePosition,
} from "./rules";
import { context, detail, log } from "./log";
export const engine = new Engine();
export let game = new Chess(),
  ai: Color = prefs.side === "b" ? "b" : "w",
  active = false,
  state = "Ready to start";
export let latest: Info | undefined,
  best = "",
  candidates = new Map<number, Info>();
let pending = 0,
  analysisOnly = false,
  retryAnalysis = false,
  dismissed = false,
  searchFen = "";
let audio: AudioContext | undefined;
export const orientation = () => (prefs.flip ? opposite(ai) : ai);
export function unlockSound() {
  if (prefs.sound) {
    audio ??= new AudioContext();
    void audio.resume();
  }
}
function playSound() {
  if (!audio || !prefs.sound) return;
  const oscillator = audio.createOscillator(),
    gain = audio.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.value = 370;
  gain.gain.setValueAtTime(0.07, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.055);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.06);
}
function transition(next: string) {
  if (next !== state)
    log("INFO", "game", "State changed", { from: state, to: next });
  state = next;
  render();
}
function cancel() {
  ++pending;
  context.search = 0;
  // Only a running search has to be killed; an idle worker stays loaded.
  if (engine.busy) engine.close();
  dismissed = false;
  clearSelection();
  el("promotion").hidden = true;
  latest = undefined;
  best = "";
  candidates.clear();
  analysisOnly = false;
  retryAnalysis = false;
}
export function reset(start = false) {
  cancel();
  context.session++;
  engine.newGame();
  game.reset();
  active = start;
  if (prefs.side !== "random") ai = prefs.side as Color;
  else if (start) ai = Math.random() < 0.5 ? "w" : "b";
  if (start) {
    game.setHeader("Event", "Chess Study practice");
    game.setHeader("White", ai === "w" ? "Stockfish 19" : "Manual");
    game.setHeader("Black", ai === "b" ? "Stockfish 19" : "Manual");
  }
  el("notice").textContent = "";
  el("analysisMessage").textContent = "";
  log("INFO", "game", start ? "Game started" : "Game reset", { ai });
  advance();
}
function advance() {
  const ending = result(game);
  if (ending) {
    active = false;
    log("INFO", "game", ending);
    transition(ending);
    return;
  }
  if (!active) {
    transition(
      game.history().length || game.fen() !== new Chess().fen()
        ? "Position loaded"
        : "Ready to start",
    );
    return;
  }
  if (game.turn() === ai) {
    void search(false);
    return;
  }
  transition("Your move");
}
function applied(uci: string) {
  const move = legalMove(game, uci);
  log("INFO", "validation", "Move accepted", {
    move: move.lan,
    san: move.san,
    capture: move.captured,
    flags: move.flags,
    promotion: move.promotion,
    check: game.isCheck(),
    fen: game.fen(),
  });
  playSound();
  best = "";
  candidates.clear();
  el("analysisMessage").textContent = "";
  advance();
}
export function manual(from: Square, to: Square) {
  if (state !== "Your move" || !active || game.turn() === ai) {
    render();
    return;
  }
  log("DEBUG", "board", "Move attempted", { from, to });
  const moves = game
    .moves({ square: from, verbose: true })
    .filter((m) => m.to === to);
  if (!moves.length) {
    log("WARNING", "validation", "Move rejected", { from, to });
    render();
    return;
  }
  if (moves[0].promotion && !prefs.queen) {
    transition("Choose promotion");
    promotion(
      to,
      game.turn(),
      orientation(),
      (p) => {
        if (state === "Choose promotion") {
          el("promotion").hidden = true;
          applied(from + to + p);
        }
      },
      cancelPromotion,
    );
  } else applied(from + to + (moves[0].promotion ? "q" : ""));
}
export function cancelPromotion() {
  if (state !== "Choose promotion") return;
  el("promotion").hidden = true;
  log("DEBUG", "board", "Promotion canceled");
  advance();
}
export function dismissResult() {
  dismissed = true;
  render();
}
export function undo() {
  if (!game.history({ verbose: true }).some((m) => m.color !== ai)) return;
  cancel();
  let m = game.undo();
  while (m && m.color === ai) m = game.undo();
  active = true;
  log("INFO", "game", "Turn undone", game.fen());
  advance();
}
export function imported(text: string, isPgn: boolean) {
  if (!text.trim())
    throw Error("Enter a " + (isPgn ? "PGN" : "FEN") + " first.");
  let next: Chess;
  if (isPgn) {
    next = new Chess();
    next.loadPgn(text.trim(), { strict: true });
    const history = next.history({ verbose: true });
    validatePosition(history[0]?.before ?? next.fen());
    validatePosition(next.fen());
    if (
      !history.length &&
      !next.getHeaders().FEN &&
      !/^\s*(?:1-0|0-1|1\/2-1\/2|\*)\s*$/.test(text)
    )
      throw Error("PGN contains no moves or setup position.");
  } else next = validatePosition(text.trim());
  cancel();
  engine.newGame();
  game = next;
  context.session++;
  active = false;
  el("notice").textContent = "";
  log("INFO", "game", isPgn ? "PGN imported" : "FEN imported", game.fen());
  advance();
}
export function resume() {
  if (!active && !game.isGameOver()) {
    cancel();
    active = true;
    advance();
  }
}
export function updateSide() {
  // A finished game keeps its sides so the history stays labelled correctly.
  if (!active && !game.isGameOver()) {
    ai = prefs.side === "b" ? "b" : "w";
    render();
  }
}
export function refreshBoard() {
  const session = context.session,
    fen = game.fen();
  draw(game, orientation(), state === "Your move", (from, to) => {
    if (session === context.session && fen === game.fen()) manual(from, to);
    else render();
  });
}
export function flip() {
  clearSelection();
  if (state === "Choose promotion") cancelPromotion();
  else render();
  log("INFO", "board", "Orientation changed", orientation());
}
export function analyze() {
  if (!game.isGameOver() && !busy() && state !== "Choose promotion")
    void search(true);
}
export function recover() {
  if (state === "Engine error") {
    el("notice").textContent = "";
    engine.close();
    void search(retryAnalysis);
  }
}
function busy() {
  return (
    state === "Loading engine" ||
    state === "Stockfish is thinking…" ||
    state === "Analyzing position…"
  );
}
async function search(analysis: boolean) {
  const token = ++pending,
    session = context.session,
    fen = game.fen(),
    turn = game.turn();
  const current = () =>
    token === pending &&
    session === context.session &&
    fen === game.fen() &&
    turn === game.turn() &&
    (analysis || (active && ai === turn));
  analysisOnly = analysis;
  best = "";
  candidates.clear();
  latest = undefined;
  searchFen = fen;
  for (let attempt = 0; attempt < 2; attempt++) {
    context.search = ++searchSerial;
    log("INFO", "engine", "Search requested", {
      session,
      fen,
      turn,
      analysis,
      attempt,
      started: Date.now(),
    });
    transition("Loading engine");
    try {
      let lastPaint = 0,
        generation = -1;
      const uci = await engine.search(
        position(game),
        budget(),
        prefs.threads,
        prefs.hash,
        analysis && el<HTMLInputElement>("multi").checked ? 3 : 1,
        turn === "w",
        (i) => {
          if (!current() || generation !== engine.generation) return;
          candidates.set(i.index, i);
          if (i.index === 1) latest = i;
          if (performance.now() - lastPaint > 125) {
            renderStats();
            lastPaint = performance.now();
          }
        },
        () => {
          generation = engine.generation;
          if (current())
            transition(
              analysis ? "Analyzing position…" : "Stockfish is thinking…",
            );
        },
        prefs.build,
      );
      if (!current() || generation !== engine.generation) return;
      if (!game.moves({ verbose: true }).some((m) => m.lan === uci))
        throw Error("Stockfish returned an illegal bestmove: " + uci);
      log("INFO", "engine", "Search completed", { uci, latest });
      if (analysis) {
        best = uci;
        analysisOnly = false;
        advance();
        el("analysisMessage").textContent =
          "Best move · " + sanLine(fen, uci) + " (" + uci + ")";
      } else applied(uci);
      return;
    } catch (e) {
      if (!current()) return;
      log("CRITICAL", "engine", "Search failed", {
        error: detail(e),
        fen,
        communication: [...engine.recent],
      });
      engine.close();
      if (attempt === 1) {
        engine.demote();
        retryAnalysis = analysis;
        el("notice").textContent =
          "Engine stopped. Your position is preserved. Restart the engine or copy a diagnostic report.";
        transition("Engine error");
      }
    }
  }
}
let searchSerial = 0;
export function renderStats() {
  const d = latest,
    fmt = (n?: number) => (n === undefined ? "N/A" : n.toLocaleString());
  const stats = el("stats");
  stats.replaceChildren();
  const reply = game
    .history({ verbose: true })
    .findLast((m) => m.color === ai);
  for (const [label, val] of Object.entries({
    "AI side": colorName(ai),
    Turn: colorName(game.turn()),
    "Last Stockfish move": reply?.san ?? "N/A",
    Depth: fmt(d?.depth),
    Nodes: fmt(d?.nodes),
    "Nodes/sec": fmt(d?.nps),
    Elapsed: d?.time === undefined ? "N/A" : (d.time / 1000).toFixed(2) + " s",
    "White eval": d?.score ?? "N/A",
  })) {
    const box = document.createElement("div"),
      dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = val;
    box.append(dt, dd);
    stats.append(box);
  }
  el("engineStatus").textContent =
    (engine.version || "Stockfish 19") +
    " · " +
    engine.status +
    (engine.build ? " · " + engine.build : "") +
    " · " +
    budget();
  el("pvLine").textContent =
    "Principal variation · " +
    (d?.pv ? sanLine(searchFen, d.pv) || "N/A" : "N/A");
  const single =
    maxThreads === 1 ||
    prefs.build !== "auto" ||
    (engine.status === "Ready" && engine.build !== "stockfish-19");
  el<HTMLInputElement>("threads").disabled = single;
  el("threadNote").textContent = single
    ? "This engine runs on one thread. Multithreading needs the automatic build and cross-origin isolation."
    : "Thread and memory limits follow the available hardware.";
  el("candidates").textContent =
    analysisOnly || best
      ? [...candidates]
          .sort(([a], [b]) => a - b)
          .map(
            ([n, i]) =>
              n +
              ". " +
              sanLine(searchFen, i.pv ?? "", 8) +
              "   " +
              (i.score ?? "N/A"),
          )
          .join("\n")
      : "";
}
export function render() {
  refreshBoard();
  renderStats();
  const ending = result(game);
  el("result").hidden = !ending || dismissed;
  el("resultText").textContent = ending;
  el("state").textContent =
    state + (active ? " · " + colorName(game.turn()) + " to move" : "");
  el("manual").textContent =
    "Manually controlled side · " +
    (!active && prefs.side === "random"
      ? "Assigned at game start"
      : colorName(opposite(ai)));
  const disabled = (id: string, b: boolean) => {
    el<HTMLButtonElement>(id).disabled = b;
  };
  disabled("start", active);
  disabled("side", active || busy());
  disabled(
    "undo",
    !game.history({ verbose: true }).some((m) => m.color !== ai),
  );
  disabled(
    "analyze",
    busy() || game.isGameOver() || state === "Choose promotion",
  );
  disabled("resume", active || game.isGameOver() || busy());
  disabled("copyBest", !best);
  el("recover").hidden = state !== "Engine error";
  el("whiteHead").textContent =
    "White · " + (ai === "w" ? "Stockfish" : "Manual");
  el("blackHead").textContent =
    "Black · " + (ai === "b" ? "Stockfish" : "Manual");
  const body = el("history");
  body.replaceChildren();
  let row: HTMLTableRowElement | undefined;
  for (const m of game.history({ verbose: true })) {
    if (!row || m.color === "w") {
      row = document.createElement("tr");
      row.insertCell().textContent = m.before.split(" ")[5];
      row.insertCell().textContent = "—";
      row.insertCell().textContent = "—";
      body.append(row);
    }
    row.cells[m.color === "w" ? 1 : 2].textContent = m.san;
  }
  if (!row) {
    row = document.createElement("tr");
    const cell = row.insertCell();
    cell.colSpan = 3;
    cell.textContent = "No moves yet";
    body.append(row);
  }
}
