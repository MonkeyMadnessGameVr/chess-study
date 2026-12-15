import { maxHash, maxThreads } from "./engine";
import { log } from "./log";
export const presets: Record<string, number> = {
  Instant: 250,
  Fast: 1000,
  Balanced: 3000,
  Strong: 5000,
  "Very Strong": 10000,
  Maximum: 30000,
  Extreme: 60000,
};
export const defaults = {
  side: "w",
  preset: "Strong",
  mode: "movetime",
  movetime: 5000,
  depth: 24,
  nodes: 1000000,
  threads: Math.min(8, maxThreads),
  hash: Math.min(128, maxHash),
  build: "auto",
  flip: false,
  coords: true,
  dots: true,
  last: true,
  check: true,
  queen: false,
  sound: false,
  verbose: false,
  theme: "Classic green",
  size: 100,
  speed: 150,
};
export const limits: Record<string, number[]> = {
  movetime: [50, 180000],
  depth: [1, 60],
  nodes: [1, 1000000000],
  threads: [1, maxThreads],
  hash: [1, maxHash],
  size: [60, 100],
  speed: [0, 300],
};
export const prefs = { ...defaults };
export type Pref = keyof typeof prefs;
const choices: Record<string, string[]> = {
  side: ["w", "b", "random"],
  preset: [...Object.keys(presets), "Custom"],
  mode: ["movetime", "depth", "nodes"],
  build: ["auto", "single", "lite"],
  theme: ["Classic green", "Walnut", "Slate"],
};
export function set(key: Pref, value: unknown) {
  if (!(key in defaults)) return;
  if (typeof defaults[key] === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) return;
    value = Math.max(
      limits[key][0],
      Math.min(limits[key][1], Math.round(value)),
    );
  } else if (
    typeof value !== typeof defaults[key] ||
    (choices[key] && !choices[key].includes(String(value)))
  )
    return;
  Object.assign(prefs, { [key]: value });
}
try {
  for (const [k, v] of Object.entries(
    JSON.parse(localStorage.getItem("chess-study.preferences") ?? "{}"),
  ))
    set(k as Pref, v);
} catch (e) {
  log("WARNING", "settings", "Preferences unavailable", String(e));
}
export function save() {
  try {
    localStorage.setItem("chess-study.preferences", JSON.stringify(prefs));
  } catch (e) {
    log("WARNING", "settings", "Temporary settings only", String(e));
  }
}
export function budget() {
  return prefs.preset === "Custom"
    ? prefs.mode + " " + prefs[prefs.mode as "depth" | "nodes" | "movetime"]
    : "movetime " + presets[prefs.preset];
}
