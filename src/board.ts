import { Chessground } from "@lichess-org/chessground";
import { type Chess, type Square, type Color } from "chess.js";
import { colorName } from "./rules";
import { prefs } from "./preferences";
import { log } from "./log";
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const api = Chessground(el("board"), {
  addDimensionsCssVarsTo: el("board").parentElement!,
  coordinates: false,
  movable: { free: false },
  premovable: { enabled: false },
  drawable: { enabled: false },
  draggable: { showGhost: true },
  disableContextMenu: true,
  events: { select: (key) => log("DEBUG", "board", "Square selected", key) },
});
el("board").addEventListener("pointerdown", (event) => {
  // A pointer event can arrive before the queued scroll event invalidates the bounds.
  api.state.dom.bounds.clear();
  const from = api.state.selected;
  const to = api.getKeyAtDomPos([event.clientX, event.clientY]);
  if (from && to && from !== to && api.state.pieces.get(to)?.color !== api.state.movable.color && !api.state.movable.dests?.get(from)?.includes(to)) {
    log("DEBUG", "board", "Destination rejected", { from, to });
  }
}, true);
export function clearSelection() {
  api.cancelMove();
}
// Observe rejected drops before Chessground restores the piece to its square.
// Only the visual transform is animated. All legal destinations come from chess.js.
function release(event: MouseEvent | TouchEvent) {
  const drag = api.state.draggable.current;
  if (!drag?.started || typeof drag.element === "function") return;
  const point = "changedTouches" in event ? event.changedTouches[0] : event;
  if (!point) return;
  const dest = api.getKeyAtDomPos([point.clientX, point.clientY]);
  if (
    dest === drag.orig ||
    (dest && api.state.movable.dests?.get(drag.orig)?.includes(dest))
  )
    return;
  log("DEBUG", "board", "Drop rejected", {
    from: drag.orig,
    to: dest ?? "outside",
  });
  if (!prefs.speed || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const piece = drag.element,
    bounds = api.state.dom.bounds(),
    key = drag.orig;
  const file = "abcdefgh".indexOf(key[0]),
    rank = Number(key[1]),
    white = api.state.orientation === "white";
  const translate = (x: number, y: number) =>
    "translate(" + x + "px," + y + "px)";
  piece.animate(
    [
      {
        transform: translate(
          point.clientX - bounds.left - bounds.width / 16,
          point.clientY - bounds.top - bounds.height / 16,
        ),
      },
      {
        transform: translate(
          ((white ? file : 7 - file) * bounds.width) / 8,
          ((white ? 8 - rank : rank - 1) * bounds.height) / 8,
        ),
      },
    ],
    { duration: prefs.speed, easing: "ease-out" },
  );
}
document.addEventListener("mouseup", release, true);
document.addEventListener("touchend", release, true);
let cursor = 0;
function focusSquare() {
  const white = api.state.orientation === "white";
  const x = cursor % 8,
    y = Math.floor(cursor / 8);
  const key = ("abcdefgh"[white ? x : 7 - x] +
    (white ? 8 - y : y + 1)) as Square;
  const board = el("board");
  board.style.setProperty("--focus-x", x * 12.5 + "%");
  board.style.setProperty("--focus-y", y * 12.5 + "%");
  const piece = api.state.pieces.get(key);
  board.setAttribute(
    "aria-label",
    "Chessboard, " +
      key +
      ", " +
      (piece ? piece.color + " " + piece.role : "empty") +
      ". Arrow keys navigate. Enter selects or moves.",
  );
  return key;
}
el("board").tabIndex = 0;
el("board").onfocus = focusSquare;
el("board").onkeydown = (e) => {
  const moves: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -8,
    ArrowDown: 8,
  };
  if (e.key in moves) {
    e.preventDefault();
    cursor = Math.max(0, Math.min(63, cursor + moves[e.key]));
    focusSquare();
  }
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    api.selectSquare(focusSquare());
  }
};
export function draw(
  game: Chess,
  orientation: Color,
  human: boolean,
  move: (from: Square, to: Square) => void,
) {
  const dests = new Map<Square, Square[]>();
  if (human)
    for (const m of game.moves({ verbose: true })) {
      const list = dests.get(m.from) ?? [];
      if (!list.includes(m.to)) list.push(m.to);
      dests.set(m.from, list);
    }
  const last = game.history({ verbose: true }).at(-1);
  api.set({
    fen: game.fen(),
    orientation: colorName(orientation),
    turnColor: colorName(game.turn()),
    check: prefs.check && game.isCheck(),
    lastMove: last ? [last.from, last.to] : undefined,
    animation: {
      enabled:
        !!prefs.speed &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches,
      duration: prefs.speed,
    },
    highlight: { lastMove: prefs.last, check: prefs.check },
    movable: {
      color: human ? colorName(game.turn()) : undefined,
      dests,
      rookCastle: false,
      showDests: prefs.dots,
      events: { after: (from, to) => move(from as Square, to as Square) },
    },
  });
  const style = document.documentElement.style;
  const colors =
    prefs.theme === "Walnut"
      ? ["#edd9b8", "#a88060"]
      : prefs.theme === "Slate"
        ? ["#dce3e3", "#8295a0"]
        : ["#eeeed2", "#769656"];
  style.setProperty("--light", colors[0]);
  style.setProperty("--dark", colors[1]);
  style.setProperty("--scale", String(prefs.size / 100));
  const labels = el("coordLabels");
  labels.replaceChildren();
  if (prefs.coords)
    for (let n = 0; n < 8; n++) {
      const rank = document.createElement("span"),
        file = document.createElement("span");
      rank.textContent = String(orientation === "w" ? 8 - n : n + 1);
      rank.style.top = n * 12.5 + "%";
      rank.style.left = "0";
      rank.classList.toggle("pale", n % 2 === 1);
      file.textContent = "abcdefgh"[orientation === "w" ? n : 7 - n];
      file.style.right = (7 - n) * 12.5 + "%";
      file.style.bottom = "0";
      file.classList.toggle("pale", n % 2 === 0);
      labels.append(rank, file);
    }
}
export function promotion(
  to: Square,
  color: Color,
  orientation: Color,
  choose: (p: string) => void,
  cancel: () => void,
) {
  const box = el("promotion");
  box.replaceChildren();
  box.hidden = false;
  const file = "abcdefgh".indexOf(to[0]);
  box.style.left = (orientation === "w" ? file : 7 - file) * 12.5 + "%";
  const top = (to[1] === "8") === (orientation === "w");
  box.style.top = top ? "0" : "auto";
  box.style.bottom = top ? "auto" : "0";
  for (const [piece, role] of Object.entries({
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
  })) {
    const b = document.createElement("button"),
      img = document.createElement("img");
    img.src = "./pieces/" + colorName(color) + "-" + role + ".svg";
    img.alt = "Promote to " + role;
    b.append(img);
    b.onclick = () => choose(piece);
    box.append(b);
  }
  const close = document.createElement("button");
  close.className = "cancel";
  close.textContent = "✕";
  close.ariaLabel = "Cancel promotion";
  close.onclick = cancel;
  box.append(close);
  box.querySelector("button")?.focus({ preventScroll: true });
}
