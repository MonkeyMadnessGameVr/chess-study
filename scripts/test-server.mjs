import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve("dist");
http
  .createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    const route = path.match(/^\/(chess|isolated)\/(.*)$/);
    if (!route) {
      res.writeHead(404).end();
      return;
    }
    const file = resolve(root, route[2] || "index.html");
    if (!file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const size = (await stat(file)).size;
      if (route[1] === "isolated") {
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
      }
      res.writeHead(200, {
        "Content-Length": size,
        "Content-Type":
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
            ".wasm": "application/wasm",
            ".webmanifest": "application/manifest+json",
            ".svg": "image/svg+xml",
            ".png": "image/png",
          }[extname(file)] || "text/plain",
      });
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(4186, "127.0.0.1");
