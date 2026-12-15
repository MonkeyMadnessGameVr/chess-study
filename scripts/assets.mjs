import {
  mkdir,
  readFile,
  writeFile,
  copyFile,
  readdir,
  cp,
  rm,
} from "node:fs/promises";
await rm("public/source", { recursive: true, force: true });
for (const dir of ["engine", "pieces", "licenses", "source"])
  await mkdir("public/" + dir, { recursive: true });
for (const name of await readdir("node_modules/stockfish/bin")) {
  if (/^stockfish-19(?:-single|-lite-single)?\.(js|wasm)$/.test(name))
    await copyFile(
      "node_modules/stockfish/bin/" + name,
      "public/engine/" + name,
    );
}
const css = await readFile(
  "node_modules/@lichess-org/chessground/assets/chessground.cburnett.css",
  "utf8",
);
const theme = [];
for (const [, role, color, data] of css.matchAll(
  /piece\.(\w+)\.(\w+)[^{]*\{[^,]+,([^']+)/g,
)) {
  const filename = color + "-" + role + ".svg";
  let svg = Buffer.from(data, "base64")
    .toString()
    .replace(
      "<svg ",
      '<svg viewBox="2 2 41 41" fill="' +
        (color === "black" ? "#41433c" : "#fcfbef") +
        '" ',
    );
  svg = svg
    .replaceAll('stroke="#000"', 'stroke="#292b24"')
    .replaceAll('fill="#000"', 'fill="#41433c"')
    .replaceAll('fill="#fff"', 'fill="#fcfbef"');
  await writeFile("public/pieces/" + filename, svg);
  theme.push(
    ".cg-wrap piece." +
      role +
      "." +
      color +
      "{background-image:url(" +
      filename +
      ")}",
  );
}
await writeFile("public/pieces/theme.css", theme.join("\n"));
for (const [from, to] of [
  ["stockfish/Copying.txt", "GPL-3.txt"],
  ["chess.js/LICENSE", "chess-js.txt"],
])
  await copyFile("node_modules/" + from, "public/licenses/" + to);
await copyFile("THIRD_PARTY_LICENSES.md", "public/licenses/NOTICE.txt");
for (const path of [
  "src",
  "scripts",
  "tests",
  "playwright.config.ts",
  "index.html",
  "vite.config.ts",
  "tsconfig.json",
  "package.json",
  "package-lock.json",
  "LICENSE",
  "README.md",
  "THIRD_PARTY_LICENSES.md",
  "public/manifest.webmanifest",
  "public/icon.svg",
  "public/icons",
]) {
  await cp(path, "public/source/" + path, { recursive: true });
}
