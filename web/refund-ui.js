// 退稅分頁：各退稅公司底下的店家能拿回幾 %（可調順序）、步驟、機場、試算、常見問題。
// 資料都在 refund-data.js，離線可用；品牌圖借用優惠券清單的圖片網址，沒有就用文字圖示。
import { PLATFORMS, SOURCES, CHECKED_AT, UNSURE, PHASES, AIRPORTS, FAQS, rateText, refundCalc, arrange, moveTo, needsRecheck, noteFor, NOTE_MAX } from './refund-data.js';
import { parseJpy, fmtTwd } from './calc.js';
import { couponLogo, couponFavs } from './coupons-ui.js';

const LS_ORDER = 'refund.order';  // { groups, stores }：只存在這支手機
const LS_NOTES = 'refund.notes';  // 各退稅公司的備註
const LS_STEPS = 'refund.steps';  // 打勾的步驟
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = (n) => '¥' + n.toLocaleString('en-US');

function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return (v && JSON.parse(v)) || fallback; } catch (e) { return fallback; }
}
function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 私密模式等：這次有效 */ }
}

const st = {
  view: 'home',      // home／steps／airports／calc／faq／平台 id（plat）
  plat: null,
  q: '',
  editing: false,
  order: lsGet(LS_ORDER, null),
  notes: lsGet(LS_NOTES, {}),
  done: lsGet(LS_STEPS, {}),
  phase: 0,
  airport: 0,
  faq: null,
  calc: { yen: '', tax: 10, coupon: 0, fee: 0, cash: false },
};
let rerender = () => {};
let getFx = () => null;
let homeScroll = 0;

export function initRefund({ onChange, fx }) { rerender = onChange; getFx = fx; }

const groups = (q = '') => arrange(st.order, couponFavs(), q);
function saveOrder(patch) {
  // 只記有動過的組，其他組繼續跟著最愛的順序
  const old = st.order || {};
  st.order = { groups: patch.groups || old.groups, stores: { ...old.stores, ...patch.stores } };
  lsSet(LS_ORDER, st.order);
}

// ---------- 圖示 ----------

const MONO = { uniqlo: 'UQ', gu: 'GU', muji: 'MUJI', montbell: 'mb', gw: 'GW', niko: 'niko', s109: '109', gfo: 'GF', '3coins': '3C', murasaki: 'MS', fancl: 'FC' };
function iconHtml(s) {
  const logo = s.coupon && couponLogo(s.coupon);
  const mono = MONO[s.id] || [...s.name][0];
  const img = logo ? `<img src="${esc(logo)}" alt="" loading="lazy" decoding="async" draggable="false" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
  return `<span class="r-icon r-icon-${s.id}${mono.length > 2 ? ' small' : ''}" aria-hidden="true">${esc(mono)}${img}</span>`;
}

const ICON = {
  no: 'M6 6l12 12M18 6L6 18',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', grip: 'M5 8h14M5 12h14M5 16h14', back: 'M15 5l-7 7 7 7', check: 'M5 12.5l4.5 4.5L19 7.5',
  steps: 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8',
  airports: 'M21 15v-2l-8-5V4a1.5 1.5 0 0 0-3 0v4l-8 5v2l8-2.5V17l-2 1.5V20l3.5-1 3.5 1v-1.5L13 17v-4.5z',
  calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  faq: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01',
};
const svg = (name, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;

// ---------- 首頁 ----------

const RATE_NOTE = `比例由各店手續費換算。現金以機場 Cash Japan 再扣 10% 估算（每筆最低 ¥100、最高 ¥500），金額小會更低。多數費率為網友整理，確認日 ${CHECKED_AT.replace(/-/g, '/')}，以店員說明和收據為準。`;

const NO_CASH = `<span class="r-no" role="img" aria-label="不能退現金">${svg('no', 20)}</span>`;

function rowHtml(p, s, sub = s.tag) {
  const r = rateText(p, s);
  const ctl = st.editing && st.view === 'home'
    ? `<button type="button" class="r-top" data-r-top="${s.id}" aria-label="${esc(s.name)} 移到這組最上面">置頂</button>
       <button type="button" class="r-grip" data-r-drag="${s.id}" aria-label="拖曳調整 ${esc(s.name)} 的順序，也可以按上下鍵">${svg('grip')}</button>`
    : `<span class="r-pct${r.hasCard ? '' : ' none'}">${esc(r.card)}</span><span class="r-pct cash${r.hasCash ? '' : ' none'}">${r.cash === '不支援' ? NO_CASH : esc(r.cash)}</span>`;
  return `<div class="r-row" data-store="${s.id}">${iconHtml(s)}<span class="r-name"><b>${esc(s.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${ctl}</div>`;
}

function noteHtml(p) {
  const note = noteFor(p.id, st.notes);
  if (st.editing) {
    return `<label class="r-memo edit"><span>備註</span><input type="text" id="rNote-${p.id}" data-r-note="${p.id}" maxlength="${NOTE_MAX}" autocomplete="off" enterkeyhint="done" placeholder="寫給自己的提醒" aria-label="${esc(p.name)} 的備註" value="${esc(note)}"></label>`;
  }
  return note ? `<p class="r-memo">${esc(note)}</p>` : '';
}

function groupHtml({ platform: p, stores }, i, all) {
  const title = `<span class="r-gname">${esc(p.name)}</span><small>${p.facts ? '看領款方式 ›' : esc(p.sub)}</small>`;
  const head = p.facts && !st.editing ? `<button type="button" class="r-gtitle" data-r-plat="${p.id}">${title}</button>`
    : `<div class="r-gtitle"><span class="r-gname">${esc(p.name)}</span>${st.editing ? '' : `<small>${esc(p.sub || '')}</small>`}</div>`;
  const ctl = st.editing
    ? `<button type="button" class="r-arrow" data-r-group="${p.id}" data-dir="-1" aria-label="${esc(p.name)} 整組上移"${i === 0 ? ' disabled' : ''}>${svg('up', 18)}</button>
       <button type="button" class="r-arrow" data-r-group="${p.id}" data-dir="1" aria-label="${esc(p.name)} 整組下移"${i === all.length - 1 ? ' disabled' : ''}>${svg('down', 18)}</button>`
    : '<span class="r-col">信用卡</span><span class="r-col">現金</span>';
  return `<section class="r-group r-tint-${p.id}" data-group="${p.id}"><div class="r-ghead">${head}${ctl}</div>${noteHtml(p)}${stores.map((s) => rowHtml(p, s)).join('')}</section>`;
}

function listHtml() {
  const g = groups(st.q);
  const bar = st.q ? '' : `<div class="r-bar"><button type="button" class="r-link" data-r-edit>${st.editing ? '完成' : '調整順序與備註'}</button>
    ${st.editing ? '<button type="button" class="r-link muted" data-r-reset>恢復預設順序</button>' : ''}</div>`;
  return bar + (g.length ? g.map(groupHtml).join('') : '<p class="r-note">還沒有這家店的資料，結帳時請問店員。</p>');
}

function homeHtml() {
  const tools = [['steps', '步驟'], ['airports', '機場'], ['calc', '試算'], ['faq', '問題']];
  return `<header class="r-hero">
      <div class="r-hero-top"><h1>稅金能拿回多少？</h1><span>2026/11/1 起新制</span></div>
      <div class="search-box"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F5E7A" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <label for="rQ" class="sr-only">搜尋店家或退稅公司</label>
        <input id="rQ" type="search" placeholder="搜尋店家或退稅公司" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="${esc(st.q)}"></div>
      <nav class="r-tools" aria-label="退稅工具">${tools.map(([v, n]) => `<button type="button" data-r-view="${v}">${svg(v)}${n}</button>`).join('')}</nav>
    </header>
    <div class="stack">
      ${needsRecheck() ? '<div class="notice">退稅資料超過 90 天沒有重新確認，手續費可能已經變動。</div>' : ''}
      <p class="r-note strong">% 是稅金拿回的比例，以 10% 稅率商品計算。90% 就是稅金 ¥1,000 拿回 ¥900。現金欄的紅色叉叉代表不能退現金。</p>
      <div class="r-list" id="rList">${listHtml()}</div>
      <p class="r-note">${RATE_NOTE}</p>
    </div>`;
}

// ---------- 子頁 ----------

const kv = (rows) => rows.map(([a, b]) => `<div class="r-kv"><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
const srcLinks = (keys) => keys.map((k) => `<a href="${esc(SOURCES[k].url)}" target="_blank" rel="noopener">${esc(SOURCES[k].label)}</a>`).join('、');

function platHtml() {
  const g = groups().find((x) => x.platform.id === st.plat);
  const p = g.platform;
  return `<dl class="card r-kvs">${kv(p.facts)}</dl>
    <section class="r-group r-tint-${p.id}"><div class="r-ghead"><div class="r-gtitle"><small>稅金拿回比例</small></div><span class="r-col">信用卡</span><span class="r-col">現金</span></div>
      ${g.stores.map((s) => rowHtml(p, s, /^\d/.test(s.note || '') ? `手續費 ${s.note}` : s.note)).join('')}</section>
    <p class="r-note">${RATE_NOTE}</p>
    <p class="r-note">資料來源：${srcLinks([p.src, ...p.stores.map((s) => s.src), 'linshibi', 'jpntaxfree', 'beurlife', 'wells', 'couponjp', 'alina', 'gaj'].filter(Boolean))}</p>`;
}

function stepsHtml() {
  const p = PHASES[st.phase];
  const any = Object.values(st.done).some(Boolean);
  return `<div class="r-phases">${PHASES.map((x, i) => `<button type="button" data-r-phase="${i}" aria-pressed="${i === st.phase}"><b>${x.name}</b><small>${x.sub}</small></button>`).join('')}</div>
    <div class="card r-steps">${p.steps.map(([t, d], i) => {
    const k = `${p.id}-${i}`;
    return `<button type="button" class="r-step" data-r-step="${k}" aria-pressed="${!!st.done[k]}"><span class="r-check" aria-hidden="true">${svg('check', 14)}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span></button>`;
  }).join('')}</div>
    <div class="notice">${esc(p.warn)}</div>
    ${any ? '<div class="r-bar"><button type="button" class="r-link muted" data-r-clear>清除所有勾選</button></div>' : ''}
    <p class="r-note">規則來源：${srcLinks(['mlit'])}</p>`;
}

function airportsHtml() {
  const a = AIRPORTS[st.airport];
  return `<div class="chips r-airports">${AIRPORTS.map((x, i) => `<button type="button" class="chip" data-r-airport="${i}" aria-pressed="${i === st.airport}">${x.name}</button>`).join('')}</div>
    <section class="card"><h2>海關退稅機台 <small>託運行李前</small></h2><dl class="r-kvs">${kv(a.kiosk)}</dl></section>
    <section class="card"><h2>領現金的地方 <small>海關完成後</small></h2><dl class="r-kvs">${kv(a.cash)}</dl>${a.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</section>
    <p class="r-note">領現金的位置與時間來自 ${srcLinks(['cashjapan', 'selfrefund'])}。海關機台樓層整理自旅客實測（${srcLinks(['alina', 'gaj'])}），以現場指標和 ${srcLinks(['customs'])} 為準。確認日 ${CHECKED_AT.replace(/-/g, '/')}。</p>`;
}

function optsHtml(name, key, opts) {
  return `<div class="r-opt"><span id="rOpt-${key}">${name}</span><div role="group" aria-labelledby="rOpt-${key}">${opts.map(([l, v]) => `<button type="button" data-r-opt="${key}" data-val="${v}" aria-pressed="${st.calc[key] === v}">${l}</button>`).join('')}</div></div>`;
}

function calcOutHtml() {
  const n = parseJpy(st.calc.yen);
  if (!n) return '<p class="r-note">輸入金額後，會顯示退稅額、手續費和實際花費。</p>';
  const c = refundCalc({ ...st.calc, yen: n });
  const fx = getFx();
  const row = (a, b) => `<div class="calc-row"><span>${a}</span><span class="num">${b}</span></div>`;
  return `<div class="card">
      ${row('結帳時付', yen(c.pay))}
      ${row('退稅額', c.ok ? yen(c.taxAmt) : '未達門檻')}
      ${c.ok ? row('店家手續費', c.storeFee ? '−' + yen(c.storeFee) : yen(0)) : ''}
      ${c.cashFee ? row('領現金手續費', '−' + yen(c.cashFee)) : ''}
      ${row('實拿退款', yen(c.back))}
      <div class="r-net"><span><b>實際花費</b><small>相當於標價的 ${((c.net / n) * 100).toFixed(1)}%</small></span><span><strong>${yen(c.net)}</strong>${fx ? `<small>約 ${fmtTwd(c.net * fx.rate)}</small>` : ''}</span></div>
    </div>
    <div class="${c.ok ? 'r-ok' : 'notice'}">${c.ok ? `已達退稅門檻：折扣後未稅 ${yen(c.ex)}。` : `折扣後未稅 ${yen(c.ex)}，還差 ${yen(c.short)} 才能退稅。`}</div>
    ${fx ? `<p class="r-note">匯率 ${fx.rate.toFixed(4)}（${esc(String(fx.date).replace(/-/g, '/'))}）</p>` : ''}`;
}

function calcHtml() {
  return `<div class="card">
      <h2><label for="rYen">同店同日合計（含稅日圓）</label></h2>
      <div class="jpy-box"><span class="yen">¥</span><input id="rYen" type="text" inputmode="numeric" enterkeyhint="done" pattern="[0-9]*" autocomplete="off" placeholder="例如 22000" value="${esc(st.calc.yen)}"></div>
      ${optsHtml('稅率', 'tax', [['10% 一般', 10], ['8% 食品', 8]])}
      ${optsHtml('優惠券', 'coupon', [['無', 0], ['5%', 5], ['7%', 7]])}
      ${optsHtml('手續費', 'fee', [['不收', 0], ['1%', 1], ['1.55%', 1.55], ['2.3%', 2.3]])}
      ${optsHtml('領款', 'cash', [['信用卡', false], ['機場現金', true]])}
    </div>
    <div id="rCalcOut" class="stack-inner" aria-live="polite">${calcOutHtml()}</div>
    <p class="r-note">優惠券以未稅金額折扣計。手續費是店家向你收的比例，以未稅金額計，可在首頁點退稅公司查看。</p>`;
}

function faqHtml() {
  return `<div class="card r-faqs">${FAQS.map(([q, a], i) => `<div><button type="button" data-r-faq="${i}" aria-expanded="${st.faq === i}"><b>${esc(q)}</b>${svg('down', 16)}</button>${st.faq === i ? `<p>${esc(a)}</p>` : ''}</div>`).join('')}</div>
    <p class="r-note">規則來源：${srcLinks(['mlit'])}，確認日 ${CHECKED_AT.replace(/-/g, '/')}。</p>`;
}

const SUB = { steps: ['退稅步驟', stepsHtml], airports: ['各機場位置', airportsHtml], calc: ['試算實拿金額', calcHtml], faq: ['常見問題', faqHtml], plat: [null, platHtml] };

export function renderRefundTab(container) {
  if (drag) return; // 拖曳中不重畫，放開後才存
  // 打字中被背景更新重畫時，把游標放回去
  const act = document.activeElement;
  const keep = act && (act.id === 'rQ' || act.id === 'rYen' || act.id.startsWith('rNote-')) ? { id: act.id, at: act.selectionStart } : null;
  if (st.view === 'home') container.innerHTML = homeHtml();
  else {
    const [title, body] = SUB[st.view];
    container.innerHTML = `<header class="r-sub"><button type="button" class="icon-btn" data-r-back aria-label="返回">${svg('back')}</button><h1>${esc(title || PLATFORMS.find((p) => p.id === st.plat).name)}</h1></header><div class="stack">${body()}</div>`;
  }
  const el = keep && document.getElementById(keep.id);
  if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.at, keep.at); } catch (e) { /* 有些欄位不支援 */ } }
}

function redraw(focusSel) {
  const y = window.scrollY;
  rerender();
  window.scrollTo(0, y);
  if (focusSel) document.querySelector(focusSel)?.focus({ preventScroll: true });
}

// 返回鍵：子頁 → 首頁。有處理就回傳 true
export function refundBack() {
  if (st.view === 'home') return false;
  st.view = 'home';
  rerender();
  window.scrollTo(0, homeScroll);
  return true;
}

function open(view, plat = null) {
  homeScroll = window.scrollY;
  st.view = view;
  st.plat = plat;
  st.editing = false;
  history.pushState({ refundSub: true }, '');
  rerender();
  window.scrollTo(0, 0);
}

// ---------- 事件（app.js 轉交過來；有處理就回傳 true） ----------

const groupOf = (storeId) => groups().find((g) => g.stores.some((s) => s.id === storeId));
function moveStore(id, to) {
  const g = groupOf(id);
  saveOrder({ stores: { [g.platform.id]: moveTo(g.stores.map((s) => s.id), id, to) } });
}

export function handleRefundClick(e) {
  const hit = (name) => e.target.closest(`[data-r-${name}]`);
  let b;
  if ((b = hit('view'))) open(b.dataset.rView);
  else if ((b = hit('plat'))) open('plat', b.dataset.rPlat);
  else if (hit('back')) { if (history.state && history.state.refundSub) history.back(); else refundBack(); }
  else if (hit('edit')) { st.editing = !st.editing; redraw('[data-r-edit]'); }
  else if (hit('reset')) { st.order = null; try { localStorage.removeItem(LS_ORDER); } catch (err) { /* ignore */ } redraw('[data-r-edit]'); }
  else if ((b = hit('top'))) { moveStore(b.dataset.rTop, 0); redraw(`[data-r-top="${b.dataset.rTop}"]`); }
  else if ((b = hit('group'))) {
    const ids = groups().map((g) => g.platform.id);
    const id = b.dataset.rGroup;
    saveOrder({ groups: moveTo(ids, id, ids.indexOf(id) + Number(b.dataset.dir)) });
    const y = b.getBoundingClientRect().top;
    rerender();
    // 整組移動後捲到同一個位置，方便連續按
    const sel = (d) => document.querySelector(`[data-r-group="${id}"][data-dir="${d}"]`);
    const next = sel(b.dataset.dir);
    window.scrollBy(0, next.getBoundingClientRect().top - y);
    (next.disabled ? sel(-Number(b.dataset.dir)) : next).focus({ preventScroll: true });
  } else if ((b = hit('phase'))) { st.phase = Number(b.dataset.rPhase); redraw(`[data-r-phase="${st.phase}"]`); }
  else if ((b = hit('step'))) { const k = b.dataset.rStep; st.done = { ...st.done, [k]: !st.done[k] }; lsSet(LS_STEPS, st.done); redraw(`[data-r-step="${k}"]`); }
  else if (hit('clear')) { st.done = {}; lsSet(LS_STEPS, st.done); redraw(); }
  else if ((b = hit('airport'))) { st.airport = Number(b.dataset.rAirport); redraw(`[data-r-airport="${st.airport}"]`); }
  else if ((b = hit('faq'))) { const i = Number(b.dataset.rFaq); st.faq = st.faq === i ? null : i; redraw(`[data-r-faq="${i}"]`); }
  else if ((b = hit('opt'))) {
    const k = b.dataset.rOpt;
    st.calc[k] = k === 'cash' ? b.dataset.val === 'true' : Number(b.dataset.val);
    redraw(`[data-r-opt="${k}"][data-val="${b.dataset.val}"]`);
  } else return false;
  return true;
}

export function handleRefundInput(e) {
  if (e.target.id === 'rQ') {
    if (e.isComposing) return true; // 選字中先不搜尋，選完會收到 compositionend
    st.q = e.target.value;
    st.editing = false;
    document.getElementById('rList').innerHTML = listHtml();
  } else if (e.target.id === 'rYen') {
    st.calc.yen = e.target.value;
    document.getElementById('rCalcOut').innerHTML = calcOutHtml();
  } else if (e.target.dataset.rNote) {
    st.notes = { ...st.notes, [e.target.dataset.rNote]: e.target.value };
    lsSet(LS_NOTES, st.notes);
  } else return false;
  return true;
}

export function handleRefundKey(e) {
  const b = e.target.closest && e.target.closest('[data-r-drag]');
  const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!b || !d) return;
  e.preventDefault();
  const id = b.dataset.rDrag;
  moveStore(id, Math.max(0, groupOf(id).stores.findIndex((s) => s.id === id) + d));
  redraw(`[data-r-drag="${id}"]`);
}

// 拖曳：被拖的那列留在原地不拆下來（拆下來手機會中斷觸控），改成把相鄰的列搬到另一邊
let drag = null; // { row, id, y, raf }
export function handleRefundDragStart(e) {
  const b = e.target.closest('[data-r-drag]');
  if (!b || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
  drag = { row: b.closest('.r-row'), id: b.dataset.rDrag, y: e.clientY, pid: e.pointerId, raf: 0 };
  drag.row.classList.add('dragging');
  const move = (ev) => { if (ev.pointerId === drag.pid) { drag.y = ev.clientY; reorder(); } };
  const end = (ev) => {
    if (ev.pointerId !== drag.pid) return;
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', end);
    document.removeEventListener('pointercancel', end);
    cancelAnimationFrame(drag.raf);
    const rows = [...drag.row.parentElement.querySelectorAll('.r-row')];
    const { row, id } = drag;
    row.classList.remove('dragging');
    drag = null;
    moveStore(id, rows.indexOf(row));
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  // 靠近上下邊緣時自動捲動
  const tick = () => {
    const top = 70, bottom = window.innerHeight - 130;
    const v = drag.y < top ? drag.y - top : drag.y > bottom ? drag.y - bottom : 0;
    const r = drag.row.parentElement.getBoundingClientRect();
    if (v && (v < 0 ? r.top < top : r.bottom > bottom)) { window.scrollBy(0, Math.max(-12, Math.min(12, v / 4))); reorder(); }
    drag.raf = requestAnimationFrame(tick);
  };
  drag.raf = requestAnimationFrame(tick);
}

function reorder() {
  const { row, y } = drag;
  const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  let n;
  while ((n = row.nextElementSibling) && y > mid(n)) row.before(n);
  while ((n = row.previousElementSibling) && n.classList.contains('r-row') && y < mid(n)) row.after(n);
}
