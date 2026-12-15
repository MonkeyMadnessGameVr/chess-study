const core = __CORE__;
const engines = __ENGINES__;
const files = [...core, ...engines];
const scope = self.registration.scope;
const prefix = "chess-study:" + scope + ":";
const name = prefix + "__VERSION__";
const address = (file) => new URL(file, scope).href;
const download = (cache, file) =>
  cache.add(new Request(address(file), { cache: "reload" }));
async function complete(cache) {
  const keys = new Set((await cache.keys()).map((k) => k.url));
  return core.every((f) => keys.has(address(f)));
}
// Static hosts cannot send these headers; without them there are no threads.
function isolate(response) {
  if (!response.status) return response;
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const older = (await caches.keys()).filter(
        (k) => k.startsWith(prefix) && k !== name,
      );
      const cache = await caches.open(name);
      for (const file of core) await download(cache, file);
      // An update must not lose an engine that already works offline.
      for (const file of engines)
        for (const key of older)
          if (await (await caches.open(key)).match(address(file))) {
            await download(cache, file);
            break;
          }
      if (!(await complete(cache))) throw Error("Incomplete offline cache");
      // Updates wait for open tabs to close so engine files never get mixed.
      if (!self.registration.active) await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (event) =>
  event.waitUntil(
    (async () => {
      event.ports[0]?.postMessage({
        name,
        complete: await complete(await caches.open(name)),
      });
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(name);
      const path = new URL(request.url).pathname.slice(
        new URL(scope).pathname.length,
      );
      const file = path === "" ? "index.html" : path;
      const cached =
        files.includes(file) && (await cache.match(address(file)));
      if (cached) return isolate(cached);
      const response = await fetch(request);
      // The page stores engines itself with cache: "reload".
      if (response.ok && engines.includes(file) && request.cache !== "reload")
        event.waitUntil(
          cache.put(address(file), response.clone()).catch(() => {}),
        );
      return isolate(response);
    })(),
  );
});
