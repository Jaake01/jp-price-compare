import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, UNSURE, CHECKED_AT, backPct, rateText, refundCalc, mergeOrder, defaultStoreOrder, arrange, moveTo, needsRecheck, noteFor } from '../refund-data.js';

const plat = (id) => PLATFORMS.find((p) => p.id === id);
const store = (id) => PLATFORMS.flatMap((p) => p.stores).find((s) => s.id === id);

test('店家 id 不重複', () => {
  const ids = PLATFORMS.flatMap((p) => p.stores.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('稅金拿回比例', () => {
  assert.equal(backPct({ fee: 0 }), 100);
  assert.equal(backPct({ fee: 0 }, true), 90);
  assert.equal(backPct({ fee: 0.33 }), 97);
  assert.equal(backPct({ fee: 2.3 }, true), 69);
  assert.equal(backPct({ fixed: 210 }), null);
  assert.equal(backPct({}), null);
});

test('列表文字：不支援、固定扣款、未確認', () => {
  assert.equal(rateText(plat('p'), store('montbell')).cash, '不支援');
  assert.equal(rateText(plat('p'), store('montbell')).card, '約 70%');
  assert.deepEqual([rateText(plat('g'), store('edion')).card, rateText(plat('g'), store('edion')).cash], ['扣 ¥210', '—']);
  assert.deepEqual([rateText(plat(UNSURE), store('nitori')).card, rateText(plat(UNSURE), store('nitori')).cash], ['未確認', '未確認']);
  assert.deepEqual([rateText(plat('r'), store('gw')).card, rateText(plat('r'), store('gw')).cash], ['未確認', '不支援']);
  assert.deepEqual([rateText(plat('j'), store('muji')).card, rateText(plat('j'), store('muji')).cash], ['87%', '78%']);
  assert.deepEqual([rateText(plat('j'), store('yamada')).card, rateText(plat('j'), store('yamada')).cash], ['100%', '90%']);
});

test('試算：7% 優惠券、1.55% 手續費', () => {
  const c = refundCalc({ yen: 22000, coupon: 7, fee: 1.55 });
  assert.deepEqual([c.pay, c.taxAmt, c.storeFee, c.back, c.net], [20460, 1860, 288, 1572, 18888]);
  assert.equal(refundCalc({ yen: 22000, coupon: 7, fee: 1.55, cash: true }).cashFee, 157);
});

test('試算：現金手續費有上下限，未達門檻不退', () => {
  assert.equal(refundCalc({ yen: 5500, cash: true }).cashFee, 100);
  assert.equal(refundCalc({ yen: 110000, cash: true }).cashFee, 500);
  const c = refundCalc({ yen: 5500, coupon: 5 });
  assert.deepEqual([c.ok, c.back, c.net, c.short], [false, 0, c.pay, 250]);
  assert.equal(refundCalc({ yen: 5400, tax: 8 }).ok, true);
});

test('預設順序：比價品牌 → 優惠券最愛 → 其他', () => {
  const o = defaultStoreOrder(plat('j'), ['bic-camera', 'takeya']);
  assert.deepEqual(o.slice(0, 5), ['uniqlo', 'gu', 'muji', 'bic', 'takeya']);
});

test('順序：存過的優先，新店補在後面，移除的忽略', () => {
  assert.deepEqual(mergeOrder(['c', 'x', 'a', 'a'], ['a', 'b', 'c']), ['c', 'a', 'b']);
  assert.deepEqual(mergeOrder(null, ['a']), ['a']);
  assert.deepEqual(moveTo(['a', 'b', 'c'], 'c', 0), ['c', 'a', 'b']);
  assert.deepEqual(moveTo(['a', 'b', 'c'], 'a', 9), ['b', 'c', 'a']);
  const g = arrange({ groups: ['p'], stores: { p: ['s109'] } });
  assert.equal(g[0].platform.id, 'p');
  assert.equal(g[0].stores[0].id, 's109');
  assert.equal(g.length, PLATFORMS.length);
});

test('搜尋店名或退稅公司', () => {
  assert.deepEqual(arrange(null, [], 'ＢＩＣ').map((g) => g.stores.map((s) => s.id)), [['bic']]);
  assert.equal(arrange(null, [], 'global blue')[0].stores.length, plat('g').stores.length);
  assert.equal(arrange(null, [], '沒有這家').length, 0);
});

test('超過 90 天提醒重新確認', () => {
  const at = Date.parse(CHECKED_AT);
  assert.equal(needsRecheck(new Date(at + 89 * 864e5)), false);
  assert.equal(needsRecheck(new Date(at + 91 * 864e5)), true);
});

test('備註：沒改過用預設，改過或清空照使用者的', () => {
  assert.equal(noteFor('s', {}), '退現金須先在平台登記');
  assert.equal(noteFor('s', { s: ' 自己寫的 ' }), '自己寫的');
  assert.equal(noteFor('s', { s: '' }), '');
  assert.equal(noteFor(UNSURE, null), '');
});
