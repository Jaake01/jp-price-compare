// 主控：路由 → 畫面、搜尋框、掃描、事件轉交、啟動。各畫面在 home／results／detail／bag／settings／coupons-ui／refund-ui。
import { search, normalize, priceSummary } from './search.js';
import { db, readCache, refresh, byKey } from './data.js';
import { store, pushSearch, clearSearches, toggleFav } from './store.js';
import * as router from './router.js';
import * as home from './home.js';
import * as results from './results.js';
import * as detail from './detail.js';
import * as bag from './bag.js';
import * as settings from './settings.js';
import { initCoupons, renderCouponsTab, handleCouponClick, handleCouponSubmit, closeEmbedButton } from './coupons-ui.js';
import { initRefund, renderRefundTab, handleRefundClick, handleRefundInput, handleRefundKey, handleRefundDragStart } from './refund-ui.js';
import { scanSupported, startScan, warmScanner } from './scanner.js';
import { $, toast, dismissToast, itemUrl, closeSheet } from './ui.js';

const content = $('#content');
const input = $('#q');

const coupons = { render: (el, r) => renderCouponsTab(el, r), click: (e) => handleCouponClick(e), submit: (e) => handleCouponSubmit(e) };
const refund = {
  render: (el, r) => renderRefundTab(el, r), click: (e) => handleRefundClick(e), input: (e) => handleRefundInput(e),
};
const VIEWS = {
  home: { view: home, tab: 'compare', title: '' }, s: { view: results, tab: 'compare', title: '搜尋' }, p: { view: detail, tab: 'compare', title: '商品' },
  bag: { view: bag, tab: 'bag', title: '清單' }, settings: { view: settings, tab: 'compare', title: '設定' },
  coupons: { view: coupons, tab: 'coupons', title: '優惠券' }, refund: { view: refund, tab: 'refund', title: '退稅' },
};
let cur = null; // { name, view, r }

function render(focusSel) {
  const r = router.route();
  const v = VIEWS[r.name] || VIEWS.home;
  const name = VIEWS[r.name] ? r.name : 'home';
  if (name !== 's') results.stop();
  cur = { name, view: v.view, r };
  document.body.dataset.view = name;
  document.title = v.title ? `${v.title}・日牌比價` : '日牌比價';
  for (const a of document.querySelectorAll('#tabbar a')) { if (a.dataset.tab === v.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  // 搜尋框只在首頁與結果頁；正在打字時不改它的內容
  const searching = name === 'home' || name === 's';
  $('#top').hidden = !searching;
  $('#searchBack').hidden = name !== 's';
  if (searching) {
    const q = r.q.q || '';
    if (document.activeElement !== input || normalize(input.value) !== normalize(q)) input.value = q;
    $('#clear').hidden = !input.value;
    $('#chips').innerHTML = name === 's' ? results.brandChips(r.q) : '';
    $('#recentSearch').innerHTML = name === 'home' ? results.recentSearches() : '';
  }
  v.view.render(content, r);
  bagCount();
  themeColor();
  if (focusSel) { const el = $(focusSel); if (el) el.focus({ preventScroll: true }); }
}
// 重畫但留在原位
function rerender(focusSel) {
  const y = window.scrollY;
  render(focusSel);
  window.scrollTo(0, y);
}

function bagCount() {
  const n = store.bag.reduce((s, x) => s + (x.done ? 0 : x.qty), 0);
  $('#bagCount').hidden = !n;
  $('#bagCount').textContent = n > 99 ? '99+' : n;
}
// 手機狀態列的顏色跟著畫面最上方
function themeColor() {
  const top = $('#top').hidden ? content.querySelector('.top-bar, .page-head, .c-top, .r-hero, .r-sub, .detail-top') : $('#top');
  if (top) $('#themeColor').content = getComputedStyle(top).backgroundColor;
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeColor);
document.addEventListener('bagchange', bagCount);

// ---------- 搜尋框 ----------

function onQuery() {
  const word = input.value.trim();
  $('#clear').hidden = !input.value;
  const r = router.route(), inResults = r.name === 's';
  if (!normalize(word)) {
    if (inResults) router.go(r.q.b || r.q.c ? router.url(['s'], { b: r.q.b, c: r.q.c }) : '#/', { replace: true });
    return;
  }
  const hit = search(db.index, word, r.q.b || 'ALL');
  const href = router.url(['s'], inResults ? { ...r.q, c: null, deal: null, q: word } : { q: word });
  if (hit.mode === 'exact' && hit.jump) { // 編號完全符合：直接打開那件，返回時回到搜尋前的畫面
    pushSearch(word);
    input.blur();
    input.value = '';
    if (inResults && r.q.q) router.go('#/', { replace: true });
    router.go(itemUrl(hit.jump.entry.rec, hit.jump.matchedId));
    return;
  }
  router.go(href, { replace: inResults });
}
// 中文輸入法選字中先不搜尋；看每次輸入事件本身，不用旗標（選字中途失焦時旗標會卡住）
input.addEventListener('input', (e) => { if (!e.isComposing) onQuery(); });
input.addEventListener('compositionend', onQuery);
$('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); pushSearch(input.value); input.blur(); });
$('#clear').addEventListener('click', () => { input.value = ''; onQuery(); $('#clear').hidden = true; input.focus(); });
$('#searchBack').addEventListener('click', () => router.back('#/'));

// 輸入完收起鍵盤：按「完成／Enter」，或點畫面其他地方
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#sheet').hidden) closeSheet();
    else if (!scanner.hidden) stopScan();
  }
  if (e.key === 'Enter' && e.target.matches('input:not(form input)') && !e.isComposing) e.target.blur();
});
document.addEventListener('pointerdown', (e) => {
  const el = document.activeElement;
  if (!el || !el.matches('input, textarea') || e.target.closest('.search-box, .money-box, .field, .form, .r-memo-edit, .c-form')) return;
  el.blur();
}, true);

// ---------- 事件轉交 ----------

document.addEventListener('click', (e) => {
  const fav = e.target.closest('[data-fav-item]');
  if (fav) {
    e.preventDefault();
    const key = fav.dataset.favItem, entry = byKey(key);
    const on = toggleFav(key, entry ? { name: entry.rec.name, image: entry.rec.image, tw: priceSummary(entry.rec).now } : {});
    if (cur.name === 'bag') rerender();
    else for (const b of document.querySelectorAll(`[data-fav-item="${CSS.escape(key)}"]`)) {
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? '取消收藏' : '收藏');
      b.querySelector('svg').setAttribute('fill', on ? 'currentColor' : 'none');
    }
    toast(on ? '已收藏，降價會在「清單」標出來' : '已取消收藏');
    return;
  }
  if (e.target.closest('[data-clear-search]')) { clearSearches(); rerender(); return; }
  if (e.target.closest('[data-install]')) { settings.install(); return; }
  if (e.target.closest('[data-refresh]')) { update(true); return; }
  if (e.target.closest('[data-sheet-close]') || e.target.id === 'sheet') { closeSheet(); return; }
  if (e.target.closest('.item > a')) { const { q } = router.route(); if (q.q) pushSearch(q.q); }
  if (content.contains(e.target) && cur.view.click) cur.view.click(e, rerender);
});
content.addEventListener('input', (e) => { if (cur.view.input) cur.view.input(e); });
content.addEventListener('change', (e) => { if (cur.view.change) cur.view.change(e, rerender); });
document.addEventListener('submit', (e) => {
  if (e.target.id === 'searchForm') return;
  if (cur.view.submit) cur.view.submit(e, rerender);
});
content.addEventListener('compositionend', handleRefundInput);
content.addEventListener('keydown', handleRefundKey);
content.addEventListener('pointerdown', handleRefundDragStart);
$('#embedBack').addEventListener('click', closeEmbedButton);

// ---------- 掃描條碼 ----------

const scanner = $('#scanner');
let scanning = null;
$('#scan').hidden = !scanSupported();

function stopScan(then) { if (scanning) router.closeOverlay(then); }

$('#scan').addEventListener('click', async () => {
  if (scanning) return;
  $('#scanHint').textContent = '正在開啟相機…';
  $('#scanTorch').hidden = true;
  scanner.hidden = false;
  const s = startScan($('#scanVideo'), ({ torch }) => { $('#scanHint').textContent = '把條碼放進框裡'; $('#scanTorch').hidden = !torch; });
  scanning = s;
  router.openOverlay(() => { s.stop(); scanning = null; scanner.hidden = true; });
  let code = null;
  try { code = await s.promise; } catch (e) {
    $('#scanHint').textContent = e && e.name === 'NotAllowedError' ? '沒有相機權限，請到瀏覽器設定允許這個網頁使用相機。'
      : e && e.message === 'zxing' ? '掃描元件還沒下載，請連上網路再試一次。' : '相機打不開，請改用手動輸入。';
    return;
  }
  if (!code || scanning !== s) return; // 已取消
  if (navigator.vibrate) navigator.vibrate(60);
  stopScan(() => { results.setScanned(code); input.value = code; onQuery(); });
});
$('#scanCancel').addEventListener('click', () => stopScan());
$('#scanTorch').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  e.currentTarget.textContent = on ? '關燈' : '開燈';
  if (scanning) scanning.torch(on);
});

// ---------- 啟動 ----------

// 正在輸入時不要重畫，免得字打到一半不見
const busy = () => { const a = document.activeElement; return !!a && a !== input && a.matches('input, select, textarea'); };

async function update(manual = false) {
  const p = refresh(() => { if (cur.name === 'home') home.progress(); });
  if (manual) rerender();
  const changed = await p;
  if (changed || manual || !db.loaded) { if (!busy() || !db.loaded || manual) rerender(); }
  if (manual) toast(db.error ? '連不上網路，先用手機裡的資料' : changed ? '商品資料已更新' : '已經是最新資料');
}

(async function boot() {
  router.start(() => { dismissToast(); render(); });
  initRefund({ onChange: () => { if (cur.name === 'refund') render(); }, fx: () => db.data.FX });
  render();
  await readCache();
  if (db.loaded) rerender();
  // 優惠券更新時：在優惠券分頁，或退稅分頁（借用品牌圖）才重畫
  initCoupons(() => { if ((cur.name === 'coupons' || cur.name === 'refund') && !busy()) rerender(); });
  await update();
  setTimeout(warmScanner, 4000);
})();

// 放在背景超過 6 小時再回來：順便更新資料
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 6 * 3600 * 1000) update();
});

if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  let asked = false;
  const offer = (w) => toast('有新版本', { label: '更新', run: () => { asked = true; w.postMessage('update'); toast('更新中…', null, 0); } }, 0);
  sw.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  window.addEventListener('load', async () => {
    try {
      const reg = await sw.register('sw.js');
      const watch = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offer(w); });
      if (reg.waiting && sw.controller) offer(reg.waiting);
      watch(reg.installing); // 註冊完成前就開始下載新版時，updatefound 已經發生過
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // 開啟時、回到前景時都看看有沒有新版（瀏覽器自己檢查的時機不一定）
      const check = () => { if (!document.hidden) reg.update().catch(() => {}); };
      check();
      document.addEventListener('visibilitychange', check);
    } catch (e) { /* 不支援或私密模式：照常使用，只是不能離線 */ }
  });
}
