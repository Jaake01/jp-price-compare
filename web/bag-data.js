// 購物清單的純邏輯（不碰畫面，方便測試）。
// 一筆：{ uid, key（品牌:編號，自己加的為 null）, name, image, store, sku, color, jpy, tax, qty, tw（台灣單價，可空）, done }
import { calc, REFUND_MIN_EX_TAX } from './calc.js';

export const NEAR = 0.6; // 合計達門檻的六成以上，提醒「再買一點就能退稅」

// 依店家分組（照第一次加入的順序）。退稅門檻以「同店同日」合計，所以一組一起算
// money(store)：{ rate, cardPct, feePct, feeFixed }
export function bagGroups(items, money) {
  const map = new Map();
  for (const it of items) {
    if (!map.has(it.store)) map.set(it.store, []);
    map.get(it.store).push(it);
  }
  return [...map].map(([store, list]) => ({ store, items: list, ...groupTotal(list, money(store)) }));
}

export function groupTotal(list, m) {
  let jpy = 0, exTax = 0;
  const lines = list.map((it) => {
    const sum = it.jpy * it.qty;
    const ex = Math.round(sum / (1 + it.tax / 100));
    jpy += sum;
    exTax += ex;
    return { it, sum, ex };
  });
  const ok = exTax >= REFUND_MIN_EX_TAX;
  const card = (jpy * m.rate * m.cardPct) / 100;
  const pay = jpy * m.rate + card;
  const backJpy = ok ? Math.max(0, jpy - exTax - (exTax * m.feePct) / 100 - m.feeFixed) : 0;
  const back = backJpy * m.rate;
  // 和台灣比：只算有台灣價格的，退稅依未稅金額分攤
  let tw = 0, twCost = 0;
  for (const { it, sum, ex } of lines) {
    if (!it.tw || !it.jpy) continue;
    tw += it.tw * it.qty;
    twCost += (jpy ? pay * (sum / jpy) : 0) - (exTax ? back * (ex / exTax) : 0);
  }
  return {
    jpy, exTax, ok,
    pay: Math.round(pay),
    back: Math.round(back),
    after: Math.round(pay - back),
    save: tw ? Math.round(tw - twCost) : null,
    short: Math.max(0, REFUND_MIN_EX_TAX - exTax),
    progress: Math.min(1, exTax / REFUND_MIN_EX_TAX),
  };
}

export function bagTotal(groups) {
  const t = { jpy: 0, pay: 0, back: 0, after: 0, save: null, count: 0, done: 0, doneAfter: 0 };
  for (const g of groups) {
    for (const k of ['jpy', 'pay', 'back', 'after']) t[k] += g[k];
    if (g.save != null) t.save = (t.save || 0) + g.save;
    for (const it of g.items) { t.count += it.qty; if (it.done) t.done += it.qty; }
  }
  return t;
}

// 把這件加進去之後，同一家店的合計（商品頁用：「加上清單裡的，已達門檻」）
export function withBag(items, store, jpy, tax) {
  const same = items.filter((x) => x.store === store);
  const ex = same.reduce((s, x) => s + Math.round((x.jpy * x.qty) / (1 + x.tax / 100)), 0);
  const mine = Math.round(jpy / (1 + tax / 100));
  return { count: same.length, exTax: ex + mine, ok: ex + mine >= REFUND_MIN_EX_TAX, short: Math.max(0, REFUND_MIN_EX_TAX - ex - mine) };
}

export function bagText(groups, total) {
  const yen = (n) => '¥' + n.toLocaleString('en-US');
  const twd = (n) => 'NT$' + n.toLocaleString('en-US');
  const out = ['日本購物清單'];
  for (const g of groups) {
    out.push('', `【${g.store}】合計 ${yen(g.jpy)}${g.ok ? '（可退稅）' : ''}`);
    for (const it of g.items) {
      out.push(`${it.done ? '✓' : '□'} ${it.name}${it.color ? `（${it.color}）` : ''} ×${it.qty}　${it.jpy ? yen(it.jpy * it.qty) : '價格未填'}${it.sku ? `　編號 ${it.sku}` : ''}`);
    }
  }
  out.push('', `總計 ${yen(total.jpy)}，約 ${twd(total.pay)}${total.back ? `，退稅後 ${twd(total.after)}` : ''}`);
  return out.join('\n');
}
