// 清單分頁：購物清單（依店家合計退稅門檻）、收藏、看過的。
import { bagGroups, bagTotal, bagText, NEAR } from './bag-data.js';
import { nowPrice, priceSummary } from './search.js';
import { BRANDS, LABEL, byKey, money, rate } from './data.js';
import { STORE_NAMES } from './refund-data.js';
import { parseJpy } from './calc.js';
import { store, addToBag, updateBag, removeFromBag, restoreToBag, setBag, toggleFav } from './store.js';
import { $, esc, yen, twd, icon, imgHtml, miniHtml, cardHtml, openSheet, closeSheet, share, toast } from './ui.js';
import { url } from './router.js';

// 台灣價格用最新的；商品下架了就用加入時記下的價格
function live() {
  return store.bag.map((it) => {
    const e = it.key && byKey(it.key);
    if (!e) return it;
    const v = e.rec.variants.find((x) => (x.ids || []).includes(it.sku) && (!it.color || x.color === it.color)) || e.rec.variants.find((x) => (x.ids || []).includes(it.sku));
    return { ...it, tw: v ? nowPrice(v) : it.tw };
  });
}

function lineHtml(it) {
  const sum = it.jpy * it.qty;
  const name = it.key && byKey(it.key) ? `<a href="${esc(url(['p', ...it.key.split(':')], { m: it.sku }))}">${esc(it.name)}</a>` : `<span>${esc(it.name)}</span>`;
  return `<li class="line${it.done ? ' done' : ''}"><button type="button" class="tick" data-done="${esc(it.uid)}" aria-pressed="${it.done}" aria-label="${esc(it.name)} 已買">${icon('check', 16)}</button>
    ${imgHtml(it.image, 'pic thumb')}
    <div class="line-main">${name}<small>${esc([it.color, it.sku && `編號 ${it.sku}`].filter(Boolean).join('・'))}</small>
      <div class="line-foot"><div class="stepper"><button type="button" data-qty="-1" data-uid="${esc(it.uid)}" aria-label="${it.qty > 1 ? '減一件' : '從清單移除'}">${icon(it.qty > 1 ? 'minus' : 'trash', 16)}</button><b>${it.qty}</b><button type="button" data-qty="1" data-uid="${esc(it.uid)}" aria-label="加一件">${icon('plus', 16)}</button></div>
      <button type="button" class="line-price" data-edit="${esc(it.uid)}" aria-label="修改 ${esc(it.name)}"><b>${it.jpy ? yen(sum) : '填價格'}</b><small>${it.jpy ? twd(sum * rate()) : ''}${it.tax === 8 ? ' 8%' : ''}</small></button></div></div></li>`;
}

function groupHtml(g) {
  const w = Math.round(g.progress * 100);
  const taxIn = Math.ceil((g.short * 110) / 100);
  const msg = g.ok ? `可退稅，拿回約 ${twd(g.back)}` : g.progress >= NEAR ? `再買 ${yen(taxIn)} 就能退稅` : `滿 ¥5,500 可退稅，還差 ${yen(taxIn)}`;
  return `<section class="bag-group"><header><h2>${esc(g.store)}</h2><b>${yen(g.jpy)}</b></header>
    <div class="thr-bar${g.ok ? ' ok' : ''}"><i style="width:${w}%"></i></div><p class="thr-msg${g.ok ? ' ok' : ''}">${msg}</p>
    <ul>${g.items.map(lineHtml).join('')}</ul></section>`;
}

function summaryHtml(t) {
  const { budget } = store.settings;
  const over = budget && t.after > budget;
  return `<div class="bag-sum"><p>全部買齊，退稅後</p><strong>${twd(t.after)}</strong>
    <dl><div><dt>日幣合計</dt><dd>${yen(t.jpy)}</dd></div><div><dt>退稅拿回</dt><dd>${twd(t.back)}</dd></div>${t.save != null ? `<div class="${t.save >= 0 ? 'win' : ''}"><dt>和台灣比</dt><dd>${t.save >= 0 ? '省' : '貴'} ${twd(Math.abs(t.save))}</dd></div>` : ''}</dl>
    ${budget ? `<div class="budget${over ? ' over' : ''}"><i style="width:${Math.min(100, (t.after / budget) * 100).toFixed(1)}%"></i></div><p>${over ? `超出預算 ${twd(t.after - budget)}` : `預算還剩 ${twd(budget - t.after)}`}</p>` : ''}</div>`;
}

function bagHtml() {
  if (!store.bag.length) {
    return `<div class="empty"><h2>清單還是空的</h2><p>在商品頁按「加入購物清單」，這裡會幫你算每家店離退稅門檻還差多少、總共要多少台幣。</p><a class="btn primary" href="#/">去找商品</a><button type="button" class="btn" data-custom>自己加一件</button></div>`;
  }
  const groups = bagGroups(live(), money), t = bagTotal(groups);
  return `${summaryHtml(t)}
    <div class="bag-tools"><span>${t.done ? `已買 ${t.done}／${t.count} 件` : `${t.count} 件`}</span><button type="button" data-custom>${icon('plus', 18)}自己加</button><button type="button" data-share-bag>${icon('share', 18)}分享</button></div>
    ${groups.map(groupHtml).join('')}
    ${t.done ? '<button type="button" class="btn wide" data-clear-done>移除已買的</button>' : ''}
    <p class="foot">退稅以同店同日合計計算，不同天或不同分店要分開算。</p>`;
}

function favsHtml() {
  if (!store.favs.length) return '<div class="empty"><h2>還沒有收藏</h2><p>點商品右上角的愛心，之後降價會在這裡標出來。</p><a class="btn" href="#/">去找商品</a></div>';
  return `<div class="grid">${store.favs.map((f) => {
    const e = byKey(f.key);
    if (!e) return `<article class="item gone"><div><span class="item-pic">${imgHtml(f.image)}</span><span class="item-body"><span class="name">${esc(f.name)}</span><small>台灣官網已下架</small></span></div><button type="button" class="heart" data-fav-item="${esc(f.key)}" aria-pressed="true" aria-label="取消收藏">${icon('heart', 20, 'currentColor')}</button></article>`;
    const d = f.tw ? f.tw - priceSummary(e.rec).now : 0;
    return `<div class="fav-cell">${cardHtml(e)}${d ? `<p class="${d > 0 ? 'down' : ''}">比收藏時${d > 0 ? '降' : '漲'} ${twd(Math.abs(d))}</p>` : ''}</div>`;
  }).join('')}</div>`;
}

function recentHtml() {
  const list = store.recent.map(byKey).filter(Boolean);
  return list.length ? `<div class="grid three">${list.map(miniHtml).join('')}</div>` : '<div class="empty"><h2>還沒有看過的商品</h2><a class="btn" href="#/">去找商品</a></div>';
}

const TABS = [['', '購物清單'], ['favs', '收藏'], ['recent', '看過']];
export function render(el, { seg }) {
  const view = seg[0] || '';
  const n = { '': store.bag.length, favs: store.favs.length, recent: 0 };
  el.innerHTML = `<header class="page-head"><h1>清單</h1><nav class="seg wide" aria-label="清單種類">${TABS.map(([v, l]) => `<a href="#/bag${v ? '/' + v : ''}" data-replace aria-current="${v === view}">${l}${n[v] ? ` ${n[v]}` : ''}</a>`).join('')}</nav></header>
    <div class="page">${view === 'favs' ? favsHtml() : view === 'recent' ? recentHtml() : bagHtml()}</div>`;
}

// ---------- 自己加／修改 ----------

function formSheet(it = null) {
  const names = [...new Set([...BRANDS.map((b) => LABEL[b]), ...store.bag.map((x) => x.store), ...STORE_NAMES])];
  const v = it || { name: '', store: '', jpy: '', tax: 10, qty: 1, tw: '' };
  openSheet(it ? '修改商品' : '自己加一件', `<form id="bagForm" class="form" data-uid="${esc(it ? it.uid : '')}">
    <label>商品名稱<input name="name" required maxlength="120" autocomplete="off" value="${esc(v.name)}" placeholder="例如 合利他命"></label>
    <label>店家<input name="store" list="shops" maxlength="40" autocomplete="off" value="${esc(v.store)}" placeholder="例如 唐吉訶德"${it && it.key ? ' readonly' : ''}></label>
    <datalist id="shops">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <div class="form-row"><label>日幣單價（含稅）<input name="jpy" inputmode="numeric" autocomplete="off" value="${esc(v.jpy || '')}" placeholder="3990"></label>
      <label>稅率<select name="tax"><option value="10"${v.tax === 10 ? ' selected' : ''}>10% 一般</option><option value="8"${v.tax === 8 ? ' selected' : ''}>8% 食品</option></select></label></div>
    <div class="form-row"><label>數量<input name="qty" inputmode="numeric" autocomplete="off" value="${esc(v.qty)}"></label>
      <label>台灣單價（可不填）<input name="tw" inputmode="numeric" autocomplete="off" value="${esc(v.tw || '')}"${it && it.key ? ' readonly' : ''}></label></div>
    <button type="submit" class="btn primary">${it ? '儲存' : '加入清單'}</button></form>`);
}

export function submit(e, rerender) {
  if (e.target.id !== 'bagForm') return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)), uid = e.target.dataset.uid;
  const x = { name: f.name, store: f.store.trim(), jpy: parseJpy(f.jpy), tax: Number(f.tax), qty: Math.max(1, Math.min(99, parseJpy(f.qty) || 1)), tw: parseJpy(f.tw) || null };
  closeSheet(() => {
    if (uid) updateBag(uid, x); else addToBag(x);
    rerender();
    document.dispatchEvent(new CustomEvent('bagchange'));
  });
}

function remove(uid, rerender) {
  const gone = removeFromBag(uid);
  rerender();
  if (gone) toast(`已移除「${gone.it.name.slice(0, 14)}」`, { label: '復原', run: () => { restoreToBag(gone); rerender(); } }, 5000);
}

export function click(e, rerender) {
  const hit = (s) => e.target.closest(s);
  let b;
  if ((b = hit('[data-done]'))) { updateBag(b.dataset.done, { done: b.getAttribute('aria-pressed') !== 'true' }); rerender(`[data-done="${b.dataset.done}"]`); }
  else if ((b = hit('[data-qty]'))) {
    const it = store.bag.find((x) => x.uid === b.dataset.uid), q = it.qty + Number(b.dataset.qty);
    if (q < 1) return remove(it.uid, rerender);
    updateBag(it.uid, { qty: q });
    rerender(`[data-qty="${b.dataset.qty}"][data-uid="${it.uid}"]`);
  } else if ((b = hit('[data-edit]'))) formSheet(store.bag.find((x) => x.uid === b.dataset.edit));
  else if (hit('[data-custom]')) formSheet();
  else if (hit('[data-clear-done]')) {
    const old = store.bag;
    setBag(old.filter((x) => !x.done));
    rerender();
    toast('已移除買過的商品', { label: '復原', run: () => { setBag(old); rerender(); } }, 5000);
  } else if (hit('[data-share-bag]')) {
    const groups = bagGroups(live(), money);
    share({ title: '日本購物清單', text: bagText(groups, bagTotal(groups)) });
  }
}
