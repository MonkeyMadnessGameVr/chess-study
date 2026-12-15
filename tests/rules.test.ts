import { it, expect, describe } from "vitest";
import { Chess } from "chess.js";
import {
  legalMove,
  result,
  sanLine,
  validatePosition,
  position,
} from "../src/rules";
const play = (g: Chess, moves: string) =>
  moves.split(" ").forEach((m) => legalMove(g, m));
describe("validated moves", () => {
  it("starts with both kings, 32 pieces and White to move", () => {
    const g = new Chess();
    expect(g.board().flat().filter(Boolean)).toHaveLength(32);
    expect(g.get("e1")?.type).toBe("k");
    expect(g.get("e8")?.type).toBe("k");
    expect(g.turn()).toBe("w");
  });
  it("accepts a knight jump and a pawn capture", () => {
    const g = new Chess();
    play(g, "g1f3 d7d5 e2e4 d5e4");
    expect(g.get("e4")).toEqual({ type: "p", color: "b" });
    expect(g.board().flat().filter(Boolean)).toHaveLength(31);
  });
  it.each(["e2e5", "e7e5", "a1a3", "g1e2", "e1e2", "e2e4q", "zzzz"])(
    "rejects %s without mutation",
    (m) => {
      const g = new Chess(),
        fen = g.fen();
      expect(() => legalMove(g, m)).toThrow();
      expect(g.fen()).toBe(fen);
    },
  );
  it("rejects backward and obstructed pawns", () => {
    const g = new Chess("7k/8/8/8/4r3/4P3/8/K7 w - - 0 1");
    for (const m of ["e3e2", "e3e4", "e3e5"])
      expect(() => legalMove(g, m)).toThrow();
  });
  it("rejects pinned moves and moving into check", () => {
    const g = new Chess("4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1");
    expect(() => legalMove(g, "e2d2")).toThrow();
    const k = new Chess("7k/8/8/8/8/8/r7/4K3 w - - 0 1");
    expect(() => legalMove(k, "e1e2")).toThrow();
  });
  it.each([
    ["e1g1", "f1"],
    ["e1c1", "d1"],
  ] as const)("castles %s and undoes it", (m, sq) => {
    const g = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"),
      fen = g.fen();
    legalMove(g, m);
    expect(g.get(sq)?.type).toBe("r");
    g.undo();
    expect(g.fen()).toBe(fen);
  });
  it("rejects castling through attack", () => {
    const g = new Chess("k4r2/8/8/8/8/8/8/4K2R w K - 0 1");
    expect(() => legalMove(g, "e1g1")).toThrow();
  });
  it("captures en passant and preserves UCI history", () => {
    const g = new Chess();
    play(g, "e2e4 a7a6 e4e5 d7d5 e5d6");
    expect(g.get("d5")).toBeUndefined();
    expect(position(g)).toBe(
      "position startpos moves e2e4 a7a6 e4e5 d7d5 e5d6",
    );
  });
  it.each(["q", "r", "b", "n"])("promotes to %s", (p) => {
    const g = new Chess("7k/P7/8/8/8/8/8/K7 w - - 0 1");
    legalMove(g, "a7a8" + p);
    expect(g.get("a8")?.type).toBe(p);
    expect(position(g)).toContain("position fen ");
  });
  it("detects checkmate", () => {
    const g = new Chess();
    play(g, "f2f3 e7e5 g2g4 d8h4");
    expect(result(g)).toBe("Black wins by checkmate");
  });
  it("detects repetition", () => {
    const g = new Chess();
    play(g, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8");
    expect(result(g)).toContain("threefold");
  });
  it.each([
    ["7k/5K2/6Q1/8/8/8/8/8 b - - 0 1", "stalemate"],
    ["7k/8/8/8/8/8/8/K7 w - - 0 1", "insufficient"],
    ["7k/8/8/8/8/8/8/KR6 w - - 100 51", "fifty"],
  ])("detects terminal FEN %s", (fen, reason) =>
    expect(result(new Chess(fen))).toContain(reason),
  );
  it.each([
    "bad",
    "8/8/8/8/8/8/8/8 w - - 0 1",
    "7k/8/8/8/8/8/8/4K3 w K - 0 1",
    "7k/8/8/8/8/8/8/K6R w - - 0 1",
  ])("rejects impossible import %s", (fen) =>
    expect(() => validatePosition(fen)).toThrow(),
  );
});

describe("principal variation", () => {
  const start = new Chess().fen();
  it("reads UCI moves as algebraic notation", () =>
    expect(sanLine(start, "e2e4 e7e5 g1f3")).toBe("e4 e5 Nf3"));
  it("stops at the first move that does not fit the position", () =>
    expect(sanLine(start, "e2e4 e2e4 g1f3")).toBe("e4"));
});
