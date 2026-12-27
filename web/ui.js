// 共用的畫面元件：圖示、商品卡、提示訊息、彈出面板。
import { fmtTwd } from './calc.js';
import { priceSummary } from './search.js';
import { LABEL, saving, keyOf } from './data.js';
import { isFav } from './store.js';
import { url, openOverlay, closeOverlay } from './router.js';

export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const yen = (n) => '¥' + Math.round(n).toLocaleString('en-US');
export const twd = fmtTwd;
export const pctText = (x) => Math.round(Math.abs(x) * 100) + '%';

export function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', share: 'M12 15V4M8 7.5L12 3.5l4 4M6 11H5v9h14v-9h-1',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z',
  bag: 'M5 8h14l1 12H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  talk: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12.5h5', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', refresh: 'M19 12a7 7 0 1 1-2-4.9M19 4v4h-4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  down: 'M12 4v13M6.5 11.5L12 17l5.5-5.5M5 20.5h14',
};
export const icon = (name, size = 22, fill = 'none') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

const HANGER = '<svg class="ph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6a2 2 0 1 1 2-2M12 6v1.5L3 14h18l-9-6.5M4 14v2h16v-2"/></svg>';
// 圖片載不到（沒網路、下架）就移除 img，露出底下的衣架圖示
export function imgHtml(src, cls = 'pic', lazy = true) {
  return `<span class="${cls}">${HANGER}${src ? `<img src="${esc(src)}" alt=""${lazy ? ' loading="lazy"' : ''} decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}

export const brandTag = (b) => `<span class="brand">${esc(LABEL[b])}</span>`;

export function heartHtml(key, cls = 'heart') {
  const on = isFav(key);
  return `<button type="button" class="${cls}" data-fav-item="${esc(key)}" aria-pressed="${on}" aria-label="${on ? '取消收藏' : '收藏'}">${icon('heart', 20, on ? 'currentColor' : 'none')}</button>`;
}

// 黃色吊牌：只用在「日本比較便宜」
export function saveTag(entry) {
  const s = saving(entry);
  if (!s) return '';
  return s.pct >= 0.01 ? `<span class="save-tag">省 ${pctText(s.pct)}</span>` : '<span class="save-tag no">台灣較便宜</span>';
}

export function priceHtml(rec) {
  const s = priceSummary(rec);
  const word = rec.brand === 'NITORI' ? '其他款式' : '部分顏色';
  const other = s.low != null ? `${word}${s.lowSale && !s.sale ? '特價' : ''} ${twd(s.low)} 起` : s.high != null ? `${word} ${twd(s.high)}` : '';
  return `<span class="now${s.sale ? ' sale' : ''}">${twd(s.now)}</span>${s.sale ? `<s>${twd(s.price)}</s>` : ''}${other ? `<small>${other}</small>` : ''}`;
}

export const itemUrl = (rec, matched) => url(['p', rec.brand, rec.id], { m: matched && matched !== rec.id ? matched : null });

export function cardHtml(entry, matchedId) {
  const rec = entry.rec, s = saving(entry), key = keyOf(rec);
  return `<article class="item"><a href="${esc(itemUrl(rec, matchedId))}">
      <span class="item-pic">${imgHtml(rec.image)}${saveTag(entry)}</span>
      <span class="item-body"><span class="meta">${brandTag(rec.brand)}<span class="id">${esc(matchedId || rec.id)}</span></span>
        <span class="name">${esc(rec.name)}</span>
        <span class="prices">${priceHtml(rec)}</span>
        ${s ? `<span class="jp-line">日本 ${yen(s.jpy)}<i>退稅後 ${twd(s.after)}</i></span>` : ''}</span></a>
      ${heartHtml(key)}</article>`;
}

// 小卡（首頁橫向捲動）
export function miniHtml(entry) {
  const rec = entry.rec, s = saving(entry), p = priceSummary(rec);
  return `<a class="mini" href="${esc(itemUrl(rec))}"><span class="item-pic">${imgHtml(rec.image)}${s && s.pct >= 0.01 ? saveTag(entry) : ''}</span>
    <span class="brand">${esc(LABEL[rec.brand])}</span><span class="name">${esc(rec.name)}</span>
    <span class="mini-price">${s ? `<b>${twd(s.after)}</b><s>${twd(p.now)}</s>` : `<b>${twd(p.now)}</b>`}</span></a>`;
}

// ---------- 提示訊息 ----------

let toastTimer = null, toastAt = 0;
export function toast(text, action = null, ms = 3500) {
  const el = $('#toast');
  toastAt = ms ? Date.now() : Infinity; // ms=0：一直留著（有新版本）
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  el.hidden = false;
  if (action) el.querySelector('button').addEventListener('click', () => { el.hidden = true; action.run(); });
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// 換頁或打開面板時收掉舊訊息；剛剛才跳出來的（例如刪除後回上一頁）留著
export function dismissToast(force = false) {
  if (toastAt === Infinity || (!force && Date.now() - toastAt < 600)) return;
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
}

// ---------- 彈出面板 ----------

let opener = null;
export function openSheet(title, html, cls = '') {
  const el = $('#sheet');
  dismissToast(true);
  opener = document.activeElement;
  el.innerHTML = `<div class="sheet-card ${cls}" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
      <div class="sheet-top"><h2 id="sheetTitle">${esc(title)}</h2><button type="button" class="icon-btn" data-sheet-close aria-label="關閉">${icon('close', 20)}</button></div>
      <div class="sheet-body">${html}</div></div>`;
  el.hidden = false;
  document.body.classList.add('locked');
  for (const x of document.querySelectorAll('.app > :not(#sheet)')) x.inert = true;
  openOverlay(() => {
    el.hidden = true;
    el.innerHTML = '';
    document.body.classList.remove('locked');
    for (const x of document.querySelectorAll('.app > [inert]')) x.inert = false;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  });
  el.querySelector('[data-sheet-close]').focus({ preventScroll: true });
  return el;
}
export const closeSheet = (then) => closeOverlay(then);

export async function share({ title, text, link }) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url: link }); return; }
    await navigator.clipboard.writeText([text, link].filter(Boolean).join('\n'));
    toast('已複製，可以貼給朋友');
  } catch (e) {
    if (e && e.name !== 'AbortError') toast('沒辦法分享，請改用截圖');
  }
}
