export const levels = [
  "TRACE",
  "DEBUG",
  "INFO",
  "WARNING",
  "ERROR",
  "CRITICAL",
] as const;
type Level = (typeof levels)[number];
export let verbose = false;
export const setVerbose = (v: boolean) => {
  verbose = v;
};
export const context = { session: 0, search: 0 };
type Entry = {
  time: string;
  level: Level;
  category: string;
  event: string;
  session: number;
  search: number;
  data: unknown;
};
export const logs: Entry[] = [];
/** Errors survive even when routine events push them out of the main buffer. */
export const errorLogs: Entry[] = [];
export function clearLogs() {
  logs.length = 0;
  errorLogs.length = 0;
}
export function log(
  level: Level,
  category: string,
  event: string,
  data: unknown = null,
) {
  if (level === "TRACE" && !verbose) return;
  const entry = {
    time: new Date().toISOString(),
    level,
    category,
    event,
    ...context,
    data,
  };
  logs.push(entry);
  if (level === "ERROR" || level === "CRITICAL") {
    errorLogs.push(entry);
    if (errorLogs.length > 200) errorLogs.shift();
  }
  if (logs.length > 1800) logs.splice(0, 100);
}
export function detail(e: unknown) {
  if (!(e instanceof Error)) return String(e);
  // Firefox and Safari stacks do not repeat the message.
  const stack = e.stack ?? "";
  return stack.includes(e.message) ? stack : e + "\n" + stack;
}
window.addEventListener("error", (e) =>
  log("ERROR", "browser", e.message, detail(e.error)),
);
window.addEventListener("unhandledrejection", (e) =>
  log("ERROR", "browser", "Unhandled rejection", detail(e.reason)),
);
