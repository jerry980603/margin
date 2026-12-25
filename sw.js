/* Margin 獨立版的 service worker（build.js 產生 sw.js：填入版本和檔案清單）
   - 第一次打開時把全部檔案存進快取，之後沒網路也打得開
   - 新版本先在背景下載好，畫面跳「有新版本」，按了才換（不會作答到一半被換掉）
   - 字型（Google Fonts）用過就存著；GitHub 同步的請求不經過快取 */
"use strict";
const VERSION = "margin-13825fda9f19", FONTS = "margin-fonts", FILES = ["./","app.js","beike-cards.js","beike-core.js","essay-page.js","essay.html","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","index.html","manifest.webmanifest","mistakes.js","setup-page.js","setup.html","standalone.js","stats.js","vocab-extra.js","vocab-groups.js","vocab-pairs.js","vocab-senses.js","vocab-store.js","vocab/bank.js","vocab/core.js","vocab/dist.js","vocab/p1.js","vocab/prio.js","vocab/w1.js","vocab/w10.js","vocab/w11.js","vocab/w12.js","vocab/w13.js","vocab/w14.js","vocab/w15.js","vocab/w16.js","vocab/w17.js","vocab/w18.js","vocab/w19.js","vocab/w2.js","vocab/w20.js","vocab/w21.js","vocab/w22.js","vocab/w23.js","vocab/w24.js","vocab/w25.js","vocab/w26.js","vocab/w27.js","vocab/w28.js","vocab/w29.js","vocab/w3.js","vocab/w30.js","vocab/w31.js","vocab/w32.js","vocab/w33.js","vocab/w34.js","vocab/w35.js","vocab/w36.js","vocab/w37.js","vocab/w38.js","vocab/w39.js","vocab/w4.js","vocab/w40.js","vocab/w41.js","vocab/w42.js","vocab/w43.js","vocab/w44.js","vocab/w45.js","vocab/w46.js","vocab/w47.js","vocab/w48.js","vocab/w5.js","vocab/w6.js","vocab/w7.js","vocab/w8.js","vocab/w9.js","weak-page.js","weak.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== FONTS).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin === location.origin) {
    e.respondWith(caches.open(VERSION).then((c) =>
      c.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === "navigate" ? c.match("./") : null))
        .then((hit) => hit || fetch(req))));
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(FONTS).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
  }
});
