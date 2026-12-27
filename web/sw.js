// 離線快取。網頁檔案整組一起換版：新版全部下載好才切換，不會新舊檔案混用。
// 商品資料與匯率由 data.js 自己存在 Cache Storage（data-v1）。
const BUILD = '__BUILD__'; // 發布時由 crawler/site.py 換成網頁檔案的雜湊
const DEV = BUILD.startsWith('__');
const SHELL = 'shell-' + BUILD;
const IMAGES = 'img-v1';
const SCAN = 'scan-v1'; // 掃描元件約 1 MB，用到或閒置時才抓
const MAX_IMAGES = 400;
const SHELL_FILES = ['./', 'index.html', 'styles.css', 'app.js', 'version.js', 'router.js', 'store.js', 'data.js', 'ui.js', 'home.js', 'results.js', 'detail.js', 'bag.js', 'bag-data.js', 'settings.js',
  'search.js', 't2s.js', 'calc.js', 'scanner.js', 'coupons-data.js', 'coupons-ui.js', 'refund-data.js', 'refund-ui.js', 'manifest.webmanifest',
  'vendor/fonts/barlow-semi-condensed-latin-600-normal.woff2', 'vendor/fonts/barlow-semi-condensed-latin-700-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(SHELL_FILES.map((f) => new Request(f, { cache: 'reload' })));
    // 從舊的快取方式（shell-v數字）升級時沒有「更新」按鈕可按，直接切換
    const old = (await caches.keys()).some((k) => /^shell-v\d+$/.test(k));
    if (old || !self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  const keep = [SHELL, IMAGES, SCAN, 'data-v1'];
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trimImages() {
  const c = await caches.open(IMAGES);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_IMAGES))) await c.delete(k);
}

async function cacheFirst(cacheName, req, onStore, timeout) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  // 圖片伺服器一直不回應時要放棄，否則新版本會等它而換不過去
  const res = await fetch(req, timeout && AbortSignal.timeout ? { signal: AbortSignal.timeout(timeout) } : undefined);
  if (res.ok || res.type === 'opaque') {
    // 空間不足存不進去時，這次還是照樣顯示
    c.put(req, res.clone()).then(onStore).catch(() => {});
  }
  return res;
}

async function shell(req) {
  const c = await caches.open(SHELL);
  if (DEV) { try { return await fetch(req); } catch (e) { /* 離線：用快取 */ } }
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try { return await fetch(req); } catch (e) { return new Response('離線中', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.includes('/data/')) return; // 交給 data.js 處理
    if (url.pathname.includes('/vendor/zxing/')) { e.respondWith(cacheFirst(SCAN, req)); return; }
    if (req.mode === 'navigate') { e.respondWith(shell(new Request(new URL('index.html', self.registration.scope)))); return; }
    e.respondWith(shell(req));
    return;
  }
  if (req.destination === 'image') {
    e.respondWith(cacheFirst(IMAGES, req, trimImages, 15000).catch(() => new Response('', { status: 503 })));
  }
});
