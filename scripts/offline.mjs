import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map((f) =>
    (f.parentPath + "/" + f.name).replaceAll("\\", "/").split("dist/").pop(),
  )
  .filter((p) => !p.startsWith("source/") && p !== "sw.js")
  .sort();
const hash = createHash("sha256");
for (const file of files) hash.update(await readFile("dist/" + file));
const key = hash.digest("hex").slice(0, 16);
// Large engine builds are cached on demand: each device only needs one of them.
const onDemand = (file) => /^engine\/stockfish-19(-single)?\./.test(file);
const template = await readFile("scripts/sw.template.js", "utf8");
await writeFile(
  "dist/sw.js",
  template
    .replace("__CORE__", JSON.stringify(files.filter((f) => !onDemand(f))))
    .replace("__ENGINES__", JSON.stringify(files.filter(onDemand)))
    .replace("__VERSION__", key),
);
console.log("Offline manifest:", files.length, "assets, revision", key);
