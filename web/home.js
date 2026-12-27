// 首頁：品牌、日本買最划算、日幣換算、最近看過。
import { calc, parseJpy, breakEven } from './calc.js';
import { BRANDS, LABEL, db, deals, byKey, rate, rateText, money, staleBrands, saving } from './data.js';
import { store, hideTip, clearRecent } from './store.js';
import { $, esc, yen, twd, icon, miniHtml, toast } from './ui.js';
import { url } from './router.js';

const conv = { mode: 'jpy', val: '', tax: 10 };

const tagArt = `<svg class="tag-art" viewBox="0 0 150 190" role="img" aria-label="UNIQLO 吊牌示意：編號 341-486103，輸入後面六位數 486103">
  <path d="M34 6h82l28 28v142a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V34z" fill="#fff" stroke="#17140F" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="75" cy="27" r="7" fill="none" stroke="#17140F" stroke-width="2.5"/>
  <text x="20" y="62" font-size="11" fill="#6B665E">商品番号</text>
  <rect x="50" y="68" width="66" height="24" rx="4" fill="#FFD500"/>
  <text x="20" y="86" font-size="17" font-weight="700" fill="#17140F" font-family="Barlow Semi Condensed, sans-serif">341-<tspan dx="1">486103</tspan></text>
  <path d="M20 104v30M25 104v30M28 104v30M34 104v30M37 104v30M43 104v30M49 104v30M52 104v30M58 104v30M62 104v30M68 104v30M71 104v30M77 104v30M83 104v30M87 104v30M93 104v30M96 104v30M102 104v30M108 104v30M112 104v30M118 104v30M122 104v30M128 104v30" stroke="#17140F" stroke-width="2"/>
  <text x="130" y="168" text-anchor="end" font-size="24" font-weight="700" fill="#17140F" font-family="Barlow Semi Condensed, sans-serif">¥5,990</text></svg>`;
export const howTo = `<div class="howto">${tagArt}<div><p><b>輸入吊牌編號</b>UNIQLO、GU 打後面六位數，整串照抄也可以。</p><p><b>掃條碼</b>MUJI、宜得利直接掃最快。</p><p><b>打關鍵字</b>中文、日文都能搜，例如「羽絨」「ダウン」。</p></div></div>`;

const section = (title, right, body) => `<section class="block"><div class="block-head"><h2>${title}</h2>${right || ''}</div>${body}</section>`;

function brandGrid() {
  return `<nav class="brands" aria-label="依品牌逛">${BRANDS.map((b) => `<a href="${url(['s'], { b })}" class="b-${b}"><span>${esc(LABEL[b])}</span></a>`).join('')}
    <a href="${url(['s'], { b: 'ALL', deal: 1 })}" class="b-deal"><span>省最多排行</span></a></nav>`;
}

function dealsHtml() {
  const list = deals(12);
  if (!list.length) return '';
  const best = Math.max(...list.map((e) => saving(e).pct));
  return section('日本買更划算', `<a class="more-link" href="${url(['s'], { b: 'ALL', deal: 1 })}">看全部${icon('next', 14)}</a>`,
    `<p class="block-note">日本官網價退稅後和台灣官網相比，最多省 ${Math.round(best * 100)}%</p><div class="rail">${list.map(miniHtml).join('')}</div>`);
}

function convHtml() {
  const jp = conv.mode === 'jpy';
  return section('換算', `<div class="seg" role="group" aria-label="換算方向"><button type="button" data-conv="jpy" aria-pressed="${jp}">日圓</button><button type="button" data-conv="twd" aria-pressed="${!jp}">台幣</button></div>`,
    `<div class="card conv"><label class="money-box" for="convVal"><span>${jp ? '¥' : 'NT$'}</span><input id="convVal" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="${jp ? '日本含稅價' : '台灣賣多少'}" value="${esc(conv.val)}"></label>
      <div class="seg wide" role="group" aria-label="稅率"><button type="button" data-ctax="10" aria-pressed="${conv.tax === 10}">10% 一般</button><button type="button" data-ctax="8" aria-pressed="${conv.tax === 8}">8% 食品</button></div>
      <div id="convOut" aria-live="polite">${convOut()}</div></div>`);
}

function convOut() {
  const n = parseJpy(conv.val), r = rate();
  if (!r) return db.loaded ? '<p class="hint">還沒有匯率資料，連上網路後會自動下載。</p>' : '';
  if (!n) return `<p class="hint">${esc(rateText())}</p>`;
  const m = { ...money(''), feePct: 0 };
  if (conv.mode === 'twd') {
    return `<dl class="rows"><div class="main"><dt>退稅後打平</dt><dd>${yen(breakEven(n, conv.tax, r, m))}</dd></div><div><dt>沒退稅打平</dt><dd>${yen(breakEven(n, conv.tax, r, m, false))}</dd></div></dl>
      <p class="hint">日本標價低於這個數字，就比台灣便宜。${esc(rateText())}</p>`;
  }
  const c = calc(n, conv.tax, r, 0, m);
  return `<dl class="rows"><div class="main"><dt>換算台幣</dt><dd>${twd(c.pay)}</dd></div><div><dt>退稅後</dt><dd>${twd(c.refund)}</dd></div></dl>
    <p class="hint">${c.meetsThreshold ? '已達退稅門檻。' : `同店同日滿 ${yen(c.thresholdInclTax)} 才能退稅。`}${esc(rateText())}</p>`;
}

function recentHtml() {
  const list = store.recent.map(byKey).filter(Boolean).slice(0, 12);
  if (!list.length) return '';
  return section('最近看過', '<button type="button" class="more-link" data-clear-recent>清除</button>', `<div class="rail">${list.map(miniHtml).join('')}</div>`);
}

function statusHtml() {
  if (!db.loaded) {
    if (db.loading || !db.error) {
      const p = db.progress;
      return `<div class="card loading" role="status"><b>正在下載商品資料${p && p.total ? ` ${p.done}/${p.total}` : ''}</b><progress max="${p && p.total ? p.total : 1}" ${p ? `value="${p.done}"` : ''}></progress><p>下載一次之後，店裡沒訊號也能查。</p></div>`;
    }
    return '<div class="notice">手機裡還沒有商品資料，請連上網路後按「重試」。<button type="button" class="btn small" data-refresh>重試</button></div>';
  }
  const stale = staleBrands();
  return stale.length ? `<div class="notice">${esc(stale.map((b) => LABEL[b]).join('、'))} 超過 3 天沒更新，價格可能已經變動。</div>` : '';
}

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installHtml() {
  if (standalone() || store.tips.install || !db.loaded) return '';
  return `<div class="card tip"><div><b>加到主畫面</b><p>像 App 一樣打開，離線也能用。</p></div><button type="button" class="btn small" data-install>怎麼加</button><button type="button" class="icon-btn" data-hide-tip="install" aria-label="不再顯示">${icon('close', 18)}</button></div>`;
}

export function render(el) {
  el.innerHTML = `<div class="page home">
    <div id="homeStatus">${statusHtml()}</div>
    ${brandGrid()}
    ${dealsHtml()}
    ${convHtml()}
    ${store.tips.howto ? '' : section('第一次用', '<button type="button" class="more-link" data-hide-tip="howto">知道了</button>', `<div class="card">${howTo}</div>`)}
    ${recentHtml()}
    ${installHtml()}
    <p class="foot">價格來自各品牌台灣與日本官網，每天更新一次，以店內標示為準。<br>非官方網站，與各品牌沒有合作關係。</p>
  </div>`;
}
export function progress() { const el = $('#homeStatus'); if (el) el.innerHTML = statusHtml(); }

export function click(e, rerender) {
  const hit = (s) => e.target.closest(s);
  let b;
  if ((b = hit('[data-conv]'))) { conv.mode = b.dataset.conv; conv.val = ''; rerender(); $('#convVal').focus({ preventScroll: true }); }
  else if ((b = hit('[data-ctax]'))) {
    conv.tax = Number(b.dataset.ctax);
    for (const x of document.querySelectorAll('[data-ctax]')) x.setAttribute('aria-pressed', String(x === b));
    $('#convOut').innerHTML = convOut();
  } else if ((b = hit('[data-hide-tip]'))) { hideTip(b.dataset.hideTip); rerender(); }
  else if (hit('[data-clear-recent]')) { clearRecent(); rerender(); toast('已清除最近看過'); }
}

export function input(e) {
  if (e.target.id !== 'convVal') return;
  conv.val = e.target.value;
  $('#convOut').innerHTML = convOut();
}
