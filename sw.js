/* anifreex — service worker: офлайн-оболочка приложения */
const CACHE = "anifreex-v57";
const IMG = "anifreex-img-v1", IMG_MAX = 200;
const ASSETS = ["./", "./index.html", "./style.css", "./storage.js", "./api.js", "./player.js", "./ui.js", "./settings.js", "./sync.js", "./extras.js", "./app.js", "./manifest.webmanifest",
  "./icon-192.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  // Кэшируем каждый файл по отдельности: если одного файла нет, остальные всё
  // равно попадут в офлайн-кэш (addAll в этом случае отменяет весь набор).
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== IMG).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  // запросы к API и шрифтам — только сеть, без кэша
  if (req.destination === "image"){
    // картинки (в т.ч. с других доменов): кэш с ограничением по количеству
    e.respondWith(caches.open(IMG).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === "opaque")){
        c.put(req, res.clone()).catch(() => {});
        c.keys().then(ks => { if (ks.length > IMG_MAX) c.delete(ks[0]); }).catch(() => {});
      }
      return res;
    }))).catch(() => Response.error()));
    return;
  }
  if (url.origin !== location.origin) return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (isPage){
    // страница: сначала сеть (чтобы обновления были видны сразу), кэш — если нет сети
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok){ const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {}); }
        return res;
      }).catch(() => caches.match(req).then(h => h || caches.match("./index.html")))
    );
    return;
  }
  // статика (иконки, манифест): сначала кэш
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && res.ok && res.type === "basic"){
        const cp = res.clone();
        caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match("./index.html")))
  );
});
