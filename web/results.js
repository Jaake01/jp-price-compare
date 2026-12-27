// 搜尋結果、品牌分類、省最多排行。條件都在網址裡：q 關鍵字、b 品牌、c 分類、a 對象、sale、jp、sort、deal。
import { search, browse, applyFilters, categoryList, normalize, DEFAULT_FILTERS } from './search.js';
import { BRANDS, LABEL, JP_BRANDS, db, deals, savingPct } from './data.js';
import { store } from './store.js';
import { $, esc, icon, cardHtml, miniHtml } from './ui.js';
import { url, go, route } from './router.js';
import { howTo } from './home.js';

const PAGE = 40;
let shown = PAGE, shownFor = '';
let observer = null;
let scanned = '';
export const setScanned = (code) => { scanned = code; };
export const stop = () => { if (observer) observer.disconnect(); observer = null; };

const AUDIENCES = [['ALL', '全部'], ['女', '女'], ['男', '男'], ['童', '童'], ['嬰', '嬰幼兒']];
const SORTS = [['rel', '相關度'], ['save', '日本省最多'], ['price_asc', '價格低到高'], ['price_desc', '價格高到低'], ['discount', '台灣折扣多']];

const filtersOf = (q) => ({ audience: q.a || 'ALL', saleOnly: q.sale === '1', jpOnly: q.jp === '1' || q.deal === '1', sort: q.sort || (q.deal === '1' ? 'save' : 'rel') });
// 改一個條件（換品牌時清掉分類）
const link = (q, patch) => url(['s'], { ...q, ...patch });
const pressed = (on) => `aria-current="${on ? 'true' : 'false'}"`;

function filterBar(q, f, { text, hasJp, hasAud }) {
  const sorts = SORTS.filter(([v]) => (hasJp || v !== 'save') && (text || q.deal !== '1' || v !== 'rel'));
  const active = f.audience !== 'ALL' || f.saleOnly || (f.jpOnly && q.deal !== '1') || !!q.sort;
  return `<div class="filters">
    ${hasAud ? `<div class="chips tight" role="group" aria-label="對象">${AUDIENCES.map(([v, l]) => `<a class="chip" href="${link(q, { a: v === 'ALL' ? null : v })}" data-replace ${pressed(f.audience === v)}>${l}</a>`).join('')}</div>` : ''}
    <div class="chips tight">
      <label class="select"><span class="sr-only">排序</span><select id="sort">${sorts.map(([v, l]) => `<option value="${v}"${f.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      ${hasJp && q.deal !== '1' ? `<a class="chip" href="${link(q, { jp: f.jpOnly ? null : 1 })}" data-replace ${pressed(f.jpOnly)}>日本較便宜</a>` : ''}
      <a class="chip" href="${link(q, { sale: f.saleOnly ? null : 1 })}" data-replace ${pressed(f.saleOnly)}>台灣特價中</a>
      ${active ? `<a class="chip plain" href="${link(q, { a: null, sale: null, jp: null, sort: null })}" data-replace>清除</a>` : ''}
    </div></div>`;
}

function categoryRail(q) {
  const cats = categoryList(db.index, q.b);
  return `<div class="chips scroll" role="group" aria-label="分類">${cats.map((c) => `<a class="chip" href="${link(q, { c: c.name })}" data-replace ${pressed(q.c === c.name)}>${esc(c.name)}</a>`).join('')}</div>`;
}

// 點品牌後：分類與這個品牌的划算商品
function brandHome(q) {
  const b = q.b;
  const cats = categoryList(db.index, b);
  const best = JP_BRANDS.includes(b) ? deals(10, b) : [];
  const total = cats.reduce((s, c) => s + c.count, 0);
  return `<div class="page">
    ${best.length ? `<section class="block"><div class="block-head"><h2>${esc(LABEL[b])} 日本買更划算</h2><a class="more-link" href="${url(['s'], { b, deal: 1 })}">看全部${icon('next', 14)}</a></div><div class="rail">${best.map(miniHtml).join('')}</div></section>` : ''}
    <section class="block"><div class="block-head"><h2>分類</h2><span class="block-count">${total.toLocaleString('en-US')} 件</span></div>
      <div class="cats">${cats.map((c) => `<a href="${url(['s'], { b, c: c.name })}"><span>${esc(c.name)}</span><small>${c.count}</small></a>`).join('')}</div></section>
    ${best.length ? '' : `<p class="foot">${b === 'MUJI' ? 'MUJI 日本官網價抓不到，商品頁可以直接連到日本官網查。' : `${esc(LABEL[b])} 沒有日本官網價，在店裡輸入吊牌價就能比。`}</p>`}
  </div>`;
}

function emptyHtml(q, r) {
  const num = r.mode !== 'text', word = q.q.trim();
  const isScan = scanned && normalize(word) === normalize(scanned);
  const brand = q.b && q.b !== 'ALL';
  return `<div class="page"><div class="empty"><h2>台灣官網查無${num ? '編號' : ''}「${esc(word)}」</h2>
      <p>${num ? '這件可能沒有在台灣賣，或編號打錯了。' : '換個說法試試，例如「夾克」「羽絨」。'}</p>
      ${!num && brand ? `<a class="btn" href="${link(q, { b: null, c: null })}">在全部品牌裡找</a>` : ''}</div>
    ${isScan ? `<div class="notice">掃到的條碼是 ${esc(scanned)}。UNIQLO、GU 吊牌下方的條碼是店內代碼，不是商品編號，請改輸入「341-486103」這類編號的後六位。</div>` : ''}
    ${num ? `<section class="block"><div class="block-head"><h2>吊牌編號怎麼看</h2></div><div class="card">${howTo}</div></section>` : ''}</div>`;
}

export function render(el, { q }) {
  stop();
  const key = JSON.stringify(q);
  if (key !== shownFor) { shown = PAGE; shownFor = key; }
  const word = (q.q || '').trim(), brand = q.b || 'ALL', deal = q.deal === '1';
  if (!db.loaded) { el.innerHTML = `<div class="page"><p class="hint" role="status">${db.error ? '還沒有商品資料，請連上網路。' : '商品資料載入中…'}</p></div>`; return; }
  if (!word && !deal && !q.c) { el.innerHTML = brand === 'ALL' ? `<div class="page">${recentSearches()}</div>` : brandHome(q); return; }

  let r;
  if (word) r = search(db.index, word, brand);
  else if (q.c) r = browse(db.index, brand, q.c);
  else r = { mode: 'browse', items: db.index.entries.filter((e) => brand === 'ALL' || e.brand === brand).map((entry) => ({ entry, matchedId: null })) };
  if (!r.items.length) { el.innerHTML = emptyHtml(q, r); return; }

  const text = r.mode === 'text';
  const byId = r.mode === 'exact' || r.mode === 'prefix'; // 編號查詢不套用篩選，避免查不到手上那件
  const f = filtersOf(q);
  const items = byId ? r.items : applyFilters(r.items, f, savingPct);
  const hasJp = r.items.some(({ entry }) => JP_BRANDS.includes(entry.brand));
  const hasAud = r.items.some(({ entry }) => (entry.rec.audience || []).length);
  const n = items.length.toLocaleString('en-US');
  const head = deal ? `<h2 class="res-title">${brand === 'ALL' ? '' : esc(LABEL[brand]) + ' '}日本省最多</h2><p class="hint">依退稅後價格計算，同店同日要滿 ¥5,500 才能退稅。共 ${n} 件。</p>`
    : r.ambiguous ? '<p class="notice">好幾個品牌都有這個編號，請點你手上那件。</p>'
      : `<p class="hint">${n} 件${byId ? '，編號符合' : items.length < r.items.length ? `，共 ${r.items.length.toLocaleString('en-US')} 件` : ''}</p>`;
  const list = items.slice(0, shown);
  el.innerHTML = `<div class="page results">${!word && q.c ? categoryRail(q) : ''}${byId ? '' : filterBar(q, f, { text, hasJp, hasAud })}${head}
    ${list.length ? `<div class="grid">${list.map(({ entry, matchedId }) => cardHtml(entry, matchedId)).join('')}</div>`
    : `<div class="empty"><h2>沒有符合篩選的商品</h2><a class="btn" href="${link(q, { a: null, sale: null, jp: null, sort: null })}" data-replace>清除篩選</a></div>`}
    ${items.length > shown ? '<div id="more"></div>' : ''}</div>`;
  const cur = $('.chips.scroll [aria-current="true"]', el);
  if (cur) cur.parentElement.scrollLeft = cur.offsetLeft - 60;
  const more = $('#more');
  if (more && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver((es) => {
      if (!es.some((x) => x.isIntersecting) || !more.isConnected) return;
      const from = shown;
      shown += PAGE;
      // 只補後面的卡片，不重畫前面的
      $('.grid', el).insertAdjacentHTML('beforeend', items.slice(from, shown).map(({ entry, matchedId }) => cardHtml(entry, matchedId)).join(''));
      if (shown >= items.length) { stop(); more.remove(); }
    }, { rootMargin: '800px' });
    observer.observe(more);
  }
}

export function recentSearches() {
  if (!store.searches.length) return '';
  return `<div class="recent-q"><span>${icon('clock', 16)}最近搜尋</span>${store.searches.map((s) => `<a class="chip" href="${url(['s'], { q: s })}">${esc(s)}</a>`).join('')}<button type="button" class="chip plain" data-clear-search>清除</button></div>`;
}

export function change(e) {
  if (e.target.id === 'sort') { const { q } = route(); go(link(q, { sort: e.target.value === (q.deal === '1' ? 'save' : 'rel') ? null : e.target.value }), { replace: true }); }
}

export const brandChips = (q) => ['ALL', ...BRANDS].map((b) => {
  const on = (q.b || 'ALL') === b;
  const patch = { b: b === 'ALL' ? null : b, c: null };
  const href = !q.q && !q.deal && b === 'ALL' ? '#/' : link(q, patch);
  return `<a class="chip" href="${href}" data-replace ${pressed(on)}>${b === 'ALL' ? '全部' : esc(LABEL[b])}</a>`;
}).join('');
