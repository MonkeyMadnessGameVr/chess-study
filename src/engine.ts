import { context, log } from "./log";
export const threaded =
  !!globalThis.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined";
export const maxThreads = threaded
  ? Math.min(16, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
  : 1;
export const maxHash = Math.min(
  256,
  Math.max(
    32,
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 2) *
      32,
  ),
);
export type Info = {
  depth?: number;
  nodes?: number;
  nps?: number;
  time?: number;
  score?: string;
  pv?: string;
  index: number;
};
export function parseInfo(line: string, white: boolean): Info {
  const tokens = line.split(" ");
  const number = (key: string) =>
    tokens.includes(key) ? Number(tokens[tokens.indexOf(key) + 1]) : undefined;
  const score = line.match(/score (cp|mate) (-?\d+)/);
  const value = score ? Number(score[2]) * (white ? 1 : -1) : 0;
  return {
    depth: number("depth"),
    nodes: number("nodes"),
    nps: number("nps"),
    time: number("time"),
    index: number("multipv") ?? 1,
    score: score
      ? score[1] === "cp"
        ? (value >= 0 ? "+" : "") + (value / 100).toFixed(2)
        : "Mate " + (value > 0 ? "+" : "") + value
      : undefined,
    pv: line.split(" pv ")[1],
  };
}
export class Engine {
  worker?: Worker;
  generation = 0;
  build = "";
  version = "";
  status = "Standby";
  recent: string[] = [];
  options = new Map<string, string>();
  lastPosition = "";
  lastMove = "";
  lastGo = "";
  private fresh = false;
  private sent = new Map<string, string>();
  private choice = "auto";
  private receive?: (line: string) => void;
  private fail?: (reason: Error) => void;
  private preferred = 0;
  private builds = threaded
    ? ["stockfish-19", "stockfish-19-single", "stockfish-19-lite-single"]
    : ["stockfish-19-single", "stockfish-19-lite-single"];
  get busy() {
    return !!this.fail;
  }
  newGame() {
    this.fresh = true;
  }
  // A multithreaded build that opens but then fails to search (for example out
  // of memory) falls back to the full single-threaded network.
  demote() {
    if (this.build === "stockfish-19") this.preferred = 1;
  }
  private choose(choice: string) {
    if (choice === this.choice) return;
    this.close();
    this.choice = choice;
    this.preferred = 0;
    const all = [
      "stockfish-19",
      "stockfish-19-single",
      "stockfish-19-lite-single",
    ];
    this.builds = all.slice(
      choice === "lite" ? 2 : choice === "single" || !threaded ? 1 : 0,
    );
  }
  close() {
    this.generation++;
    if (this.worker) {
      this.worker.terminate();
      log("INFO", "engine", "Worker terminated");
    }
    this.worker = undefined;
    this.fail?.(new Error("Search canceled"));
    this.status = "Standby";
  }
  private record(line: string) {
    this.recent.push(line);
    if (this.recent.length > 90) this.recent.shift();
    log(line.startsWith("info ") ? "TRACE" : "DEBUG", "uci", line);
  }
  private send(line: string) {
    this.record("> " + line);
    this.worker!.postMessage(line);
  }
  private wait(
    command: string,
    match: (line: string) => boolean,
    timeout: number,
    onLine?: (line: string) => void,
  ) {
    return new Promise<string>((resolve, reject) => {
      const clear = () => {
        clearTimeout(timer);
        this.receive = undefined;
        this.fail = undefined;
      };
      const timer = setTimeout(() => {
        clear();
        reject(Error("Stockfish timed out during " + command));
      }, timeout);
      this.fail = (e) => {
        clear();
        reject(e);
      };
      this.receive = (line) => {
        onLine?.(line);
        if (match(line)) {
          clear();
          resolve(line);
        }
      };
      this.send(command);
    });
  }
  private async open() {
    while (this.preferred < this.builds.length) {
      const generation = this.generation;
      this.build = this.builds[this.preferred];
      try {
        this.status = "Loading WebAssembly";
        log("INFO", "engine", "Creating worker", {
          build: this.build,
          generation,
        });
        const w = new Worker(
          new URL("./engine/" + this.build + ".js", document.baseURI),
        );
        this.worker = w;
        w.onmessage = (e) => {
          if (w === this.worker) {
            const line = String(e.data);
            this.record(line);
            this.receive?.(line);
          }
        };
        w.onerror = (e) => {
          e.preventDefault();
          if (w === this.worker) {
            const err = Error(e.message || "Worker failed");
            log("ERROR", "engine", "Worker error", err.message);
            if (this.fail) this.fail(err);
            else this.close();
          }
        };
        this.options.clear();
        this.sent.clear();
        this.fresh = false;
        await this.wait(
          "uci",
          (l) => l === "uciok",
          600000,
          (line) => {
            const option = line.match(/^option name (.+?) type /);
            if (option) this.options.set(option[1], line);
            if (line.startsWith("id name ")) this.version = line.slice(8);
          },
        );
        this.send("ucinewgame");
        await this.wait("isready", (l) => l === "readyok", 60000);
        log("INFO", "engine", "Engine ready", this.version);
        return;
      } catch (e) {
        if (generation !== this.generation) throw e;
        this.close();
        log("WARNING", "engine", "Build initialization failed", String(e));
        if (this.preferred === this.builds.length - 1) throw e;
        this.preferred++;
      }
    }
  }
  async search(
    position: string,
    go: string,
    threads: number,
    hash: number,
    pv: number,
    white: boolean,
    onInfo: (i: Info) => void,
    onReady: () => void,
    build: string,
  ) {
    this.choose(build);
    if (!this.worker) await this.open();
    if (this.fresh) {
      this.send("ucinewgame");
      this.fresh = false;
    }
    for (const [name, value] of Object.entries({
      Threads: this.build === "stockfish-19" ? threads : 1,
      Hash: hash,
      "Skill Level": 20,
      UCI_LimitStrength: "false",
      MultiPV: pv,
    })) {
      if (this.options.has(name) && this.sent.get(name) !== String(value)) {
        this.send("setoption name " + name + " value " + value);
        this.sent.set(name, String(value));
      }
    }
    await this.wait("isready", (l) => l === "readyok", 60000);
    this.lastPosition = position;
    this.lastGo = "go " + go;
    this.send(position);
    this.status = "Searching";
    onReady();
    log("INFO", "engine", "Search started", {
      position,
      go,
      generation: this.generation,
      ...context,
    });
    const ms = go.startsWith("movetime ")
      ? Number(go.split(" ")[1]) + 30000
      : 600000;
    const line = await this.wait(
      "go " + go,
      (l) => l.startsWith("bestmove"),
      ms,
      (l) => {
        if (l.startsWith("info depth ")) onInfo(parseInfo(l, white));
      },
    );
    this.status = "Ready";
    const parsed = /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)(?: ponder [a-h][1-8][a-h][1-8][qrbn]?)?$/.exec(line.trim());
    this.lastMove = parsed?.[1] ?? line;
    if (!parsed) throw Error("Malformed Stockfish response: " + line);
    return this.lastMove;
  }
}
