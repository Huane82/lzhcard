const CACHE_NAME = 'lzhcard-pwa-shell-v18.2.0';
const PRESERVED_PREFIXES = ['lzh-offline-', 'lzhcard-dict-', 'lzhcard-audio-'];

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/style.css',
  '/css/apple-theme.css',
  '/images/logo-fox.svg',
  '/images/logo.png',
  '/images/favicon-32.png',
  '/images/icon-192.png',
  '/images/icon-512.png',
  '/images/apple-touch-icon.png',
  '/images/companions/kohaku_happy.png',
  '/images/companions/kohaku_fullbody_cutout.png',
  '/images/companions/fox_pet_happy.png',
  '/images/gacha/banner_limited_kika.jpg',
  '/images/gacha/banner_standard_village.jpg',
  '/images/gacha/orb_crimson_bell.png',
  '/images/gacha/orb_azure_bell.png',
  '/data/morphology-extended.json',
  '/data/dict-en-core.json',
  '/data/dict-en-phrases.json',
  '/data/dict-en-freq-1.json',
  '/data/starter-100-en.json',
  '/data/starter-100-ja.json',
  '/data/starter-100-zh.json',
  '/data/pt-anatomy-muscles-tendons.json',
  '/data/kohaku-permanent-100.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(APP_SHELL_ASSETS.map((u) => cache.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && !PRESERVED_PREFIXES.some((p) => k.startsWith(p)))
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/v1/') || url.pathname.startsWith('/__/')) return;

  // 1. 頁面導覽：網路優先，斷網退回本地 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // 2. 離線語音、辭典資料、3D 資源包：Cache-First（優先離線秒開）
  if (
    url.pathname.startsWith('/audio/') ||
    url.pathname.startsWith('/data/') ||
    url.pathname.startsWith('/assets-3d/') ||
    url.pathname.startsWith('/images/')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            const targetCache = url.pathname.startsWith('/audio/')
              ? 'lzh-offline-audio-runtime'
              : url.pathname.startsWith('/data/')
                ? 'lzh-offline-dict-runtime'
                : CACHE_NAME;
            caches.open(targetCache).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  // 3. JS / CSS：Network-First（有網路時立即拿到最新版，斷網退回快取完整離線刷卡）
  if (url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/') || url.pathname === '/manifest.json') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
