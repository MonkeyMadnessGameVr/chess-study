import { Chess, DEFAULT_POSITION, type Square, type Color } from "chess.js";
export const colorName = (color: Color) => (color === "w" ? "white" : "black");
export const opposite = (color: Color): Color => (color === "w" ? "b" : "w");
export function result(game: Chess) {
  if (game.isCheckmate())
    return (game.turn() === "w" ? "Black" : "White") + " wins by checkmate";
  if (game.isStalemate()) return "Draw by stalemate";
  if (game.isInsufficientMaterial()) return "Draw by insufficient material";
  if (game.isThreefoldRepetition()) return "Draw by threefold repetition";
  if (game.isDrawByFiftyMoves()) return "Draw by the fifty-move rule";
  return "";
}
export function legalMove(game: Chess, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci))
    throw Error("Malformed move " + uci);
  const move = game
    .moves({ square: uci.slice(0, 2) as Square, verbose: true })
    .find((m) => m.lan === uci);
  if (!move) throw Error("Illegal move " + uci);
  return game.move(move);
}
/** Readable form of the start of an engine principal variation. */
export function sanLine(fen: string, pv: string, limit = 10) {
  const game = new Chess(fen),
    moves: string[] = [];
  for (const uci of pv.trim().split(/\s+/).slice(0, limit)) {
    try {
      moves.push(legalMove(game, uci).san);
    } catch {
      break;
    }
  }
  return moves.join(" ");
}
export function position(game: Chess) {
  const history = game.history({ verbose: true });
  const initial = history[0]?.before ?? game.fen();
  return (
    "position " +
    (initial === DEFAULT_POSITION ? "startpos" : "fen " + initial) +
    (history.length ? " moves " + history.map((m) => m.lan).join(" ") : "")
  );
}
export function validatePosition(fen: string) {
  if (fen.trim().split(/\s+/).length !== 6)
    throw Error("FEN must contain all six fields");
  const g = new Chess(fen),
    pieces = g
      .board()
      .flat()
      .filter((p) => p !== null);
  const ep = fen.trim().split(/\s+/)[3];
  if (ep !== "-") {
    const pawn = g.get((ep[0] + (g.turn() === "w" ? "5" : "4")) as Square);
    if (
      g.get(ep as Square) ||
      pawn?.type !== "p" ||
      pawn.color === g.turn() ||
      g.get((ep[0] + (g.turn() === "w" ? "7" : "2")) as Square)
    )
      throw Error("En passant target conflicts with the board");
  }
  for (const color of ["w", "b"] as const) {
    const side = pieces.filter((p) => p.color === color);
    if (side.length > 16 || side.filter((p) => p.type === "p").length > 8)
      throw Error("Too many pieces or pawns");
    const rank = color === "w" ? "1" : "8";
    for (const [right, file] of [
      ["k", "h"],
      ["q", "a"],
    ]) {
      if (
        fen
          .split(/\s+/)[2]
          .includes(color === "w" ? right.toUpperCase() : right)
      ) {
        for (const [f, t] of [
          ["e", "k"],
          [file, "r"],
        ]) {
          const p = g.get((f + rank) as Square);
          if (p?.color !== color || p.type !== t)
            throw Error("Castling rights conflict with the board");
        }
      }
    }
  }
  const previous = opposite(g.turn()),
    king = pieces.find((p) => p.color === previous && p.type === "k")!;
  if (g.isAttacked(king.square, g.turn()))
    throw Error("The side that just moved left its king in check");
  return g;
}
