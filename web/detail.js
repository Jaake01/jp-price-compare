// 商品頁：輸入吊牌價（或直接用日本官網價）看哪邊便宜、加入購物清單、出示給店員。
import { defaultVariant, hasPriceSpread, nowPrice, normalize, variantLabel } from './search.js';
import { calc, breakEven, parseJpy } from './calc.js';
import { db, LABEL, findEntry, keyOf, money, rate, rateText, jpOf, isStale } from './data.js';
import { store, addToBag, pushRecent } from './store.js';
import { withBag } from './bag-data.js';
import { feeOf } from './refund-data.js';
import { $, esc, yen, twd, icon, imgHtml, brandTag, heartHtml, fmtTime, openSheet, share, toast } from './ui.js';
import { go, back } from './router.js';

const st = { key: null, entry: null, variant: null, matched: null, jpy: '', tax: 10 };
const DAY = 24 * 60 * 60 * 1000;

export function render(el, { seg, q, path }, { keep = false } = {}) {
  const entry = findEntry(seg[0], seg[1]);
  if (!entry) {
    st.key = null;
    el.innerHTML = `${topBar('')}<div class="page"><div class="empty"><h2>${db.loaded ? '這件商品已經下架' : db.error ? '還沒有商品資料，請連上網路' : '商品資料載入中…'}</h2>${db.loaded ? '<p>台灣官網目前沒有這個編號。</p><a class="btn" href="#/">回首頁</a>' : ''}</div></div>`;
    return;
  }
  const matched = q.m ? normalize(q.m) : null;
  const key = keyOf(entry.rec) + '|' + (matched || '');
  if (key !== st.key) {
    Object.assign(st, { key, matched, variant: defaultVariant(entry.rec, matched), jpy: '', tax: 10 });
    pushRecent(keyOf(entry.rec));
  } else if (st.entry !== entry) { // 背景更新了資料：同一個顏色換成新價格
    st.variant = entry.rec.variants.find((v) => st.variant && v.color === st.variant.color && String(v.ids) === String(st.variant.ids)) || defaultVariant(entry.rec, matched);
  }
  st.entry = entry;
  st.path = path;
  const rec = entry.rec, sel = selected(), id = sku();
  const meta = db.data[rec.brand] || {};
  const old = rec.checkedAt ? Date.now() - new Date(rec.checkedAt).getTime() > 8 * DAY : isStale(meta.updatedAt); // mont-bell 每款輪流更新，看該款的確認日期
  const spread = hasPriceSpread(rec);
  el.innerHTML = `${topBar(heartHtml(keyOf(rec), 'icon-btn heart-top'))}
    <article class="detail">
      <div class="d-pic">${imgHtml(rec.image, 'pic hero', false)}</div>
      <div class="d-main">
        <header class="d-head"><p class="meta">${brandTag(rec.brand)}<span class="id">編號 ${esc(id)}</span></p>
          <h1>${esc(rec.name)}</h1>
          <p class="d-price"><span>台灣官網</span><b class="${sel.salePrice != null ? 'sale' : ''}">${twd(nowPrice(sel))}</b>${sel.salePrice != null ? `<s>${twd(sel.price)}</s>` : ''}</p>
          ${old ? `<p class="stale">價格確認於 ${esc(rec.checkedAt ? rec.checkedAt.slice(5).replace('-', '/') : fmtTime(meta.updatedAt))}，可能已經變動</p>` : ''}</header>
        ${spread ? variantsHtml(rec) : ''}
        <section class="card tagbox">
          <div class="tagbox-head"><label for="jpy">日本吊牌價（含稅）</label><div class="seg" role="group" aria-label="稅率">${[10, 8].map((t) => `<button type="button" data-tax="${t}" aria-pressed="${st.tax === t}">${t}%</button>`).join('')}</div></div>
          <label class="money-box" for="jpy"><span>¥</span><input id="jpy" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="${official() ? official().price.toLocaleString('en-US') : '例如 3990'}" value="${esc(st.jpy)}"></label>
          <p class="hint" id="jpHint">${jpHint()}</p>
        </section>
        <div id="verdict" aria-live="polite">${verdictHtml()}</div>
        <div class="d-links">
          <button type="button" data-staff>${icon('talk', 20)}<span>給店員看</span></button>
          <a href="${esc(sel.url)}" target="_blank" rel="noopener">${icon('ext', 20)}<span>台灣官網</span></a>
          ${jpLink()}
        </div>
        <p class="foot">台灣價格 ${esc(rec.checkedAt ? `確認於 ${rec.checkedAt.slice(5).replace('-', '/')}` : `更新於 ${fmtTime(meta.updatedAt)}`)}。${esc(rateText())}${store.settings.cardFee ? `，已加海外刷卡手續費 ${store.settings.cardFee}%` : '，刷卡通常會再多 1–2% 手續費，可在設定裡加上'}。</p>
      </div>
    </article>
    <div class="action-bar"><div><button type="button" class="btn primary" data-add-bag>${icon('bag', 20)}加入購物清單</button></div></div>`;
}

const topBar = (right) => `<div class="top-bar"><button type="button" class="icon-btn" data-back aria-label="返回">${icon('back')}</button><span class="spacer"></span>${right ? `<button type="button" class="icon-btn" data-share aria-label="分享這件商品">${icon('share', 21)}</button>${right}` : ''}</div>`;

function selected() {
  const { rec } = st.entry, v = st.variant;
  if (!v) return { price: rec.price, salePrice: rec.salePrice, url: rec.url, ids: [rec.id] };
  return { price: v.price, salePrice: v.salePrice, url: v.url || rec.url, ids: v.ids && v.ids.length ? v.ids : [rec.id] };
}
const sku = () => st.matched || selected().ids[0] || st.entry.rec.id;

// 有能直接比的日本官網價
function official() {
  const jp = jpOf(st.entry.rec, st.variant);
  return jp && jp.ok ? jp : null;
}

function variantsHtml(rec) {
  const size = rec.brand === 'NITORI';
  return `<section class="variants"><h2>${size ? '選尺寸或顏色' : '顏色不同，價格也不同'}</h2><div class="variant-list">${rec.variants.map((v, i) => `<button type="button" data-variant="${i}" aria-pressed="${v === st.variant}">
    <span>${esc(variantLabel(rec, v))}</span><b class="${v.salePrice != null ? 'sale' : ''}">${twd(nowPrice(v))}</b></button>`).join('')}</div></section>`;
}

function jpHint() {
  const { rec } = st.entry;
  const jp = jpOf(rec, st.variant);
  if (!jp) return rec.brand === 'MUJI' ? '看吊牌輸入，或從下方「日本官網」查價。' : '照吊牌上的含稅價輸入。';
  if (jp.why === 'sku') return `日本官網只有編號 ${esc(jp.key)} 的價格（${yen(jp.price)}），和你選的不是同一款，請照吊牌輸入。`;
  if (jp.why === 'odd') return `日本官網標 ${yen(jp.price)}，和台灣差太多，可能是整組或整箱的價格，請照吊牌輸入。`;
  const range = jp.low != null ? `，部分款式 ${yen(jp.low)} 起` : jp.high != null ? `，部分款式 ${yen(jp.high)}` : '';
  return `沒輸入時用日本官網價 ${yen(jp.price)}${jp.sale ? '（特價中）' : ''}${range}。店內可能不同，以吊牌為準。`;
}

function currentJpy() {
  const typed = parseJpy(st.jpy);
  if (typed) return { jpy: typed, from: 'tag' };
  const jp = official();
  return jp ? { jpy: jp.price, from: 'official' } : { jpy: 0, from: null };
}

function verdictHtml() {
  const { rec } = st.entry, shop = LABEL[rec.brand];
  const r = rate(), tw = nowPrice(selected()), m = money(shop);
  if (!r) return '<div class="notice">還沒有匯率資料，連上網路後會自動下載，也可以在設定裡自己填匯率。</div>';
  const { jpy, from } = currentJpy();
  if (!jpy) {
    return `<div class="card even"><p>吊牌價低於這個數字，日本就比較便宜</p><b>${yen(breakEven(tw, st.tax, r, m))}</b><small>沒有退稅的話是 ${yen(breakEven(tw, st.tax, r, m, false))}</small></div>`;
  }
  const c = calc(jpy, st.tax, r, tw, m);
  const max = Math.max(tw, c.refund);
  const bar = (label, val, cls) => `<div class="${cls}"><span>${label}</span><i style="width:${Math.max(6, (val / max) * 100).toFixed(1)}%"></i><b>${twd(val)}</b></div>`;
  const src = from === 'official' ? '以日本官網價計算' : '以你輸入的吊牌價計算';
  const fee = feeOf(shop);
  return `<div class="verdict ${c.cheaper ? 'win' : 'lose'}"><p>${src}・退稅後</p><strong>${c.diff === 0 ? '兩邊一樣價' : c.cheaper ? `日本省 ${twd(c.diff)}` : `日本貴 ${twd(-c.diff)}`}</strong>${c.diff ? `<em>${c.cheaper ? '便宜' : '貴'} ${c.pct}%</em>` : ''}</div>
    <div class="bars">${bar('台灣', tw, 'tw')}${bar('日本', c.refund, 'jp')}</div>
    ${thresholdHtml(c, shop, jpy)}
    <dl class="rows card"><div class="main"><dt>換算台幣</dt><dd>${twd(c.pay)}</dd></div>
      ${c.card ? `<div><dt>其中海外刷卡手續費</dt><dd>${twd(c.card)}</dd></div>` : ''}
      <div><dt>退稅拿回${m.feePct || m.feeFixed ? `<small>已扣店家手續費 ${esc(m.feeFixed ? yen(m.feeFixed) : `${fee && fee.approx ? '約 ' : ''}${m.feePct}%`)}</small>` : store.settings.deductFee && !fee ? '<small>店家手續費未確認，沒有扣</small>' : ''}</dt><dd>−${twd(c.back)}</dd></div>
      <div class="sum"><dt>退稅後</dt><dd>${twd(c.refund)}</dd></div></dl>`;
}

function thresholdHtml(c, shop, jpy) {
  if (c.meetsThreshold) return '<p class="thr ok">單件已達退稅門檻（未稅 ¥5,000）</p>';
  const bag = withBag(store.bag, shop, jpy, st.tax);
  if (bag.count && bag.ok) return `<p class="thr ok">加上清單裡的 ${bag.count} 件 ${esc(shop)}，已達退稅門檻</p>`;
  const no = c.diffNoRefund;
  const plain = no >= 0 ? `沒退稅仍省 ${twd(no)}` : `沒退稅會貴 ${twd(-no)}`;
  return `<p class="thr">同店同日再買 ${yen(Math.ceil((bag.short * (100 + st.tax)) / 100))} 才能退稅，${plain}</p>`;
}

// 日本官網連結。MUJI 抓不到日本價格，用條碼（JAN，台日相同）連過去自己看
function jpLink() {
  const { rec } = st.entry, sel = selected();
  let href = '';
  if (rec.brand === 'MUJI') {
    const jan = [st.matched, ...sel.ids, rec.id].find((x) => /^4[59]\d{11}$/.test(x || ''));
    if (jan) href = `https://www.muji.com/jp/ja/store/cmdty/detail/${jan}`;
  } else {
    const jp = jpOf(rec, st.variant);
    if (jp) href = jp.jp.url;
  }
  return href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${icon('ext', 20)}<span>日本官網</span></a>` : '';
}

// ---------- 給店員看 ----------

const ASK = [
  ['有庫存嗎', 'この商品の在庫はありますか？'], ['別的尺寸', '他のサイズはありますか？'], ['別的顏色', '他の色はありますか？'],
  ['可以試穿嗎', '試着してもいいですか？'], ['可以退稅嗎', '免税（リファンド）の手続きはできますか？'], ['在哪裡', 'この商品の売り場はどこですか？'],
];
function staffSheet() {
  const { rec } = st.entry;
  const jp = jpOf(rec, st.variant);
  const name = jp && jp.jp.name;
  const color = st.variant && st.variant.color;
  const el = openSheet('給店員看', `<p class="staff-ask" lang="ja" id="staffAsk">${ASK[0][1]}</p>
    <div class="staff-item">${imgHtml(rec.image, 'pic', false)}<div>${name ? `<b lang="ja">${esc(name)}</b>` : `<b>${esc(rec.name)}</b>`}<span lang="ja">品番</span><strong>${esc(sku())}</strong>${color ? `<small>${esc(color)}</small>` : ''}</div></div>
    <div class="chips" role="group" aria-label="想問什麼">${ASK.map(([zh], i) => `<button type="button" class="chip" data-ask="${i}" aria-pressed="${i === 0}">${zh}</button>`).join('')}</div>`, 'staff');
  el.querySelector('.chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ask]');
    if (!b) return;
    for (const x of el.querySelectorAll('[data-ask]')) x.setAttribute('aria-pressed', String(x === b));
    $('#staffAsk').textContent = ASK[Number(b.dataset.ask)][1];
  });
}

// ---------- 事件 ----------

const redraw = () => { $('#verdict').innerHTML = verdictHtml(); };

export function click(e, rerender) {
  const hit = (s) => e.target.closest(s);
  let b;
  if (hit('[data-back]')) back('#/');
  else if (!st.entry || !st.key) return;
  else if ((b = hit('[data-tax]'))) {
    st.tax = Number(b.dataset.tax);
    for (const x of document.querySelectorAll('[data-tax]')) x.setAttribute('aria-pressed', String(x === b));
    redraw();
  } else if ((b = hit('[data-variant]'))) {
    st.variant = st.entry.rec.variants[Number(b.dataset.variant)];
    st.matched = null;
    const y = window.scrollY;
    rerender();
    window.scrollTo(0, y);
    $(`[data-variant="${b.dataset.variant}"]`).focus({ preventScroll: true });
  } else if (hit('[data-staff]')) staffSheet();
  else if (hit('[data-share]')) {
    const { rec } = st.entry;
    share({ title: rec.name, text: `${LABEL[rec.brand]} ${rec.name}\n台灣 ${twd(nowPrice(selected()))}`, link: location.href.split('#')[0] + `#/p/${rec.brand}/${encodeURIComponent(rec.id)}` });
  } else if (hit('[data-add-bag]')) {
    const { rec } = st.entry, cur = currentJpy();
    if (!cur.jpy) { $('#jpy').focus(); toast('先輸入吊牌價，才能算總額和退稅'); return; }
    const it = addToBag({ key: keyOf(rec), name: rec.name, image: rec.image, store: LABEL[rec.brand], sku: sku(), color: (st.variant && st.variant.color) || '', jpy: cur.jpy, tax: st.tax, qty: 1, tw: nowPrice(selected()) });
    toast(it.qty > 1 ? `清單裡這件改為 ${it.qty} 件` : '已加入購物清單', { label: '看清單', run: () => go('#/bag') });
    redraw();
    document.dispatchEvent(new CustomEvent('bagchange'));
  }
}

export function input(e) {
  if (e.target.id !== 'jpy') return;
  st.jpy = e.target.value;
  redraw();
}
