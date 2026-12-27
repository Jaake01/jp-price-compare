import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bagGroups, bagTotal, withBag, bagText } from '../bag-data.js';

const item = (o) => ({ uid: 'x', key: null, name: '外套', store: 'UNIQLO', jpy: 3990, tax: 10, qty: 1, tw: null, done: false, ...o });
const money = () => ({ rate: 0.2, cardPct: 0, feePct: 0, feeFixed: 0 });

test('同一家店合計才算退稅門檻', () => {
  const [a] = bagGroups([item()], money);
  assert.deepEqual([a.exTax, a.ok, a.back, a.after, a.short], [3627, false, 0, 798, 1373]);
  const g = bagGroups([item(), item({ jpy: 1990 }), item({ store: '唐吉訶德', jpy: 1000, tax: 8 })], money);
  assert.deepEqual(g.map((x) => [x.store, x.ok]), [['UNIQLO', true], ['唐吉訶德', false]]);
  assert.deepEqual([g[0].jpy, g[0].pay, g[0].back, g[0].after], [5980, 1196, 109, 1087]);
  const t = bagTotal(g);
  assert.deepEqual([t.jpy, t.count, t.after], [6980, 3, 1287]);
});

test('和台灣比：只算有台灣價格的商品，數量也要乘', () => {
  const [g] = bagGroups([item({ jpy: 5500, tw: 1490, qty: 2 }), item({ jpy: 1100 })], money);
  assert.equal(g.save, 980); // 1490×2 − 10000×0.2
  assert.equal(bagGroups([item()], money)[0].save, null);
  assert.equal(bagTotal(bagGroups([item()], money)).save, null);
});

test('手續費：退稅先扣店家手續費', () => {
  const m = () => ({ rate: 0.2, cardPct: 1.5, feePct: 1, feeFixed: 0 });
  const [g] = bagGroups([item({ jpy: 11000 })], m);
  assert.deepEqual([g.pay, g.back, g.after], [2233, 180, 2053]);
});

test('加上清單裡同一家店的商品，看有沒有到門檻', () => {
  const w = withBag([item(), item({ store: 'GU' })], 'UNIQLO', 1990, 10);
  assert.deepEqual([w.count, w.exTax, w.ok], [1, 5436, true]);
  assert.equal(withBag([], 'UNIQLO', 1990, 10).short, 3191);
});

test('分享用的文字', () => {
  const g = bagGroups([item({ qty: 2, sku: '486624', color: '09 BLACK', done: true })], money);
  const s = bagText(g, bagTotal(g));
  assert.match(s, /✓ 外套（09 BLACK） ×2　¥7,980　編號 486624/);
  assert.match(s, /總計 ¥7,980/);
});
