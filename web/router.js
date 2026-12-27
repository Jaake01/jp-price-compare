// 網址路由（#/p/UQ/486624）：每個畫面都有自己的網址，返回鍵、重新整理、分享連結都能回到同一個畫面。
// 疊在畫面上的東西（掃描、出示給店員、表單）用 openOverlay：按返回只關掉它，不換頁。

let onRoute = () => {};
let overlay = null;      // { close, then }
const scrolls = new Map(); // 每個歷史紀錄的捲動位置
const entry = () => history.state || {};

export function parse(hash) {
  const [path, qs = ''] = String(hash || '').replace(/^#/, '').split('?');
  const seg = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (e) { return s; } });
  return { name: seg[0] || 'home', seg: seg.slice(1), q: Object.fromEntries(new URLSearchParams(qs)), path: '/' + seg.map(encodeURIComponent).join('/') };
}

export const route = () => parse(location.hash);

export function url(seg, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '' && v !== false)).toString();
  return '#/' + seg.map(encodeURIComponent).join('/') + (qs ? '?' + qs : '');
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function go(href, { replace = false } = {}) {
  if (overlay) finishOverlay();
  const cur = entry();
  if (replace) history.replaceState({ ...cur, id: cur.id || newId() }, '', href);
  else {
    scrolls.set(cur.id, window.scrollY);
    history.pushState({ id: newId(), depth: (cur.depth || 0) + 1 }, '', href);
  }
  onRoute({ pop: false, replace });
  window.scrollTo(0, 0);
}

// 返回：App 內有上一頁就回去，沒有（從分享連結進來）就到 fallback
export function back(fallback = '#/') {
  if (entry().depth > 0) history.back();
  else go(fallback, { replace: true });
}

export function openOverlay(close) {
  overlay = { close, then: null };
  history.pushState({ ...entry(), overlay: true, depth: (entry().depth || 0) + 1 }, '');
}
// 關掉疊層；then 在瀏覽紀錄退回去之後才執行（避免接著換頁時順序亂掉）
export function closeOverlay(then = null) {
  if (!overlay) { if (then) then(); return; }
  overlay.then = then;
  history.back();
}
function finishOverlay() {
  const o = overlay;
  overlay = null;
  o.close();
  if (o.then) o.then();
}

export function start(handler) {
  onRoute = handler;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const cur = entry();
  // 重新整理時如果停在疊層上，疊層已經不在了，當成一般畫面
  history.replaceState({ id: cur.id || newId(), depth: cur.depth || 0 }, '');
  let last = entry().id;
  window.addEventListener('scroll', () => { if (entry().id) scrolls.set(entry().id, window.scrollY); }, { passive: true });
  window.addEventListener('popstate', () => {
    if (overlay) { last = entry().id; return finishOverlay(); }
    if (!entry().id) history.replaceState({ id: newId(), depth: 0 }, ''); // 使用者自己改網址
    last = entry().id;
    const y = scrolls.get(last) || 0;
    onRoute({ pop: true });
    window.scrollTo(0, y);
  });
  // App 內的連結不重新載入
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(a.getAttribute('href'), { replace: a.hasAttribute('data-replace') });
  });
}
