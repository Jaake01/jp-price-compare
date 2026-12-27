import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, search, normalize, defaultVariant, hasPriceSpread, tidyName } from '../search.js';

const rec = (brand, id, name, extra = {}) => ({ brand, id, name, altIds: [], price: 590, salePrice: null,
  maxPrice: 590, category: 'T恤', variants: [{ color: 'A', price: 590, salePrice: null, ids: [id] }], ...extra });

const idx = buildIndex({
  UQ: { items: [
    rec('UQ', '470001', '撥水連帽外套'),
    rec('UQ', '483457', 'AIRism棉質T恤(短袖)', { altIds: ['474405'], salePrice: 190, variants: [
      { color: '00 WHITE', price: 390, salePrice: null, ids: ['483457'] },
      { color: '09 BLACK', price: 390, salePrice: null, ids: ['474405'] },
      { color: '10 PINK', price: 390, salePrice: 190, ids: ['483457'] }] }),
    rec('UQ', '455072', '某商品'),
  ] },
  GU: { items: [rec('GU', '470001', '輕量防風外套'), rec('GU', '352118', '短版鋪棉外套', { category: '外套' })] },
  MUJI: { items: [rec('MUJI', '4550723297400', '女棉保暖T恤', { altIds: ['4550723297417'], category: '保暖內衣' })] },
});

test('normalize：全形轉半形、去空白與連字號', () => {
  assert.equal(normalize('４８３ ４５７'), '483457');
  assert.equal(normalize('483-457'), '483457');
  assert.equal(normalize('AIRism 棉質'), 'airism棉質');
});

test('編號完全吻合 1 件 → 直接打開', () => {
  const r = search(idx, '352118');
  assert.equal(r.mode, 'exact');
  assert.equal(r.jump.entry.rec.name, '短版鋪棉外套');
});

test('編號在兩個品牌都有 → 列出全部並提示', () => {
  const r = search(idx, '470001', 'MUJI'); // 數字不受品牌按鈕影響
  assert.equal(r.items.length, 2);
  assert.equal(r.ambiguous, true);
  assert.equal(r.jump, null);
});

test('顏色編號（altIds）也查得到，並預設選那個顏色', () => {
  const r = search(idx, '474405');
  assert.equal(r.jump.entry.rec.id, '483457');
  assert.equal(defaultVariant(r.jump.entry.rec, r.jump.matchedId).color, '09 BLACK');
});

test('MUJI 其他尺寸 JAN', () => {
  assert.equal(search(idx, '4550723297417').jump.entry.rec.id, '4550723297400');
});

test('還有更長的編號以它開頭時不自動跳轉（打 JAN 打到一半）', () => {
  const r = search(idx, '455072');
  assert.equal(r.mode, 'exact');
  assert.equal(r.jump, null);
});

test('開頭相符，邊打邊縮小', () => {
  const r = search(idx, '4700');
  assert.equal(r.mode, 'prefix');
  assert.equal(r.items.length, 2);
  assert.equal(search(idx, '9999').items.length, 0);
});

test('文字：品名開頭 > 品名包含 > 分類包含，並依品牌篩選', () => {
  const r = search(idx, '外套');
  assert.deepEqual(r.items.map((i) => i.entry.rec.name), ['撥水連帽外套', '輕量防風外套', '短版鋪棉外套']);
  assert.deepEqual(search(idx, '外套', 'GU').items.map((i) => i.entry.rec.id), ['470001', '352118']);
  assert.equal(search(idx, '短版').items[0].entry.rec.name, '短版鋪棉外套'); // 開頭吻合排第一
  assert.equal(search(idx, 'airism').items.length, 1);
});

test('沒有指定顏色時預設多數顏色的價格；判斷是否有價格差異', () => {
  const r = idx.byId.get('483457')[0].rec;
  assert.equal(defaultVariant(r, null).color, '00 WHITE');
  assert.equal(hasPriceSpread(r), true);
  assert.equal(hasPriceSpread(idx.byId.get('352118')[0].rec), false);
});

import { applyFilters, filtersActive, DEFAULT_FILTERS, typicalVariant, priceSummary } from '../search.js';

test('代表價格：少數出清色不拉低整件商品', () => {
  const v = (color, price, salePrice = null) => ({ color, price, salePrice });
  // 4 色 790、1 色出清 390 → 顯示 790，補充「部分顏色特價 390 起」
  const polo = { price: 790, salePrice: 390, variants: [v('00', 790), v('02', 790), v('08', 790), v('09', 790), v('57', 790, 390)] };
  assert.equal(typicalVariant(polo).color, '00');
  assert.deepEqual(priceSummary(polo), { now: 790, price: 790, sale: false, low: 390, high: null, lowSale: true });
  // 多數顏色特價 → 顯示特價與原價
  const sale = { price: 1990, salePrice: 1490, variants: [v('01', 1990, 1490), v('09', 1990, 1490), v('18', 1990)] };
  assert.deepEqual(priceSummary(sale), { now: 1490, price: 1990, sale: true, low: null, high: 1990, lowSale: false });
  // 同樣多時取較高價
  assert.equal(nowOf(typicalVariant({ variants: [v('a', 790), v('b', 790, 390), v('c', 790), v('d', 790, 390)] })), 790);
  // 沒有各色資料
  assert.deepEqual(priceSummary({ price: 590, salePrice: 390 }), { now: 390, price: 590, sale: true, low: null, high: null, lowSale: false });
  // 排序用代表價格；只看特價仍包含部分顏色特價
  const items = [polo, { price: 500, salePrice: null }].map((rec, i) => ({ entry: { rec: { ...rec, id: String(i) } }, matchedId: null }));
  assert.deepEqual(applyFilters(items, { ...DEFAULT_FILTERS, sort: 'price_asc' }).map((x) => x.entry.rec.id), ['1', '0']);
  assert.deepEqual(applyFilters(items, { ...DEFAULT_FILTERS, saleOnly: true }).map((x) => x.entry.rec.id), ['0']);
});
const nowOf = (v) => (v.salePrice != null ? v.salePrice : v.price);

test('篩選對象、只看特價、排序', () => {
  const mk = (id, price, salePrice, audience) => ({ entry: { rec: { id, price, salePrice, audience } }, matchedId: null });
  const items = [mk('a', 990, null, ['女', '男']), mk('b', 590, 390, ['女']), mk('c', 1290, 990, ['男']), mk('d', 290, null, [])];
  const ids = (xs) => xs.map((x) => x.entry.rec.id);
  assert.deepEqual(ids(applyFilters(items, DEFAULT_FILTERS)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, audience: '女' })), ['a', 'b']);
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, audience: '男' })), ['a', 'c']);
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, saleOnly: true })), ['b', 'c']);
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, sort: 'price_asc' })), ['d', 'b', 'a', 'c']); // 特價用特價比
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, sort: 'price_desc' })), ['a', 'c', 'b', 'd']); // a、c 同為 990，保留相關度順序
  assert.deepEqual(ids(applyFilters(items, { ...DEFAULT_FILTERS, sort: 'discount' })), ['b', 'c', 'a', 'd']); // 34% > 23%
  assert.equal(filtersActive(DEFAULT_FILTERS), false);
  assert.equal(filtersActive({ ...DEFAULT_FILTERS, saleOnly: true }), true);
  assert.equal(applyFilters(items, DEFAULT_FILTERS), items); // 沒篩選時不複製
});

import { findJp, jpPriceFor } from '../search.js';

test('日本官網價格：同色代碼優先，否則用多數顏色的價格', () => {
  const jp = { items: { '475367': { url: 'u', variants: [
    { color: '00 WHITE', price: 1990, sale: false }, { color: '09 BLACK', price: 1990, sale: false },
    { color: '57 OLIVE', price: 1290, sale: true }] } } };
  const rec = { id: '465196', altIds: ['475367'] };
  const hit = findJp(jp, rec);
  assert.equal(hit.url, 'u');
  assert.equal(findJp(jp, { id: '999999' }), null);
  assert.equal(findJp(undefined, rec), null);
  assert.deepEqual(jpPriceFor(hit, '57 OLIVE'), { price: 1290, sale: true, matched: true, low: null, high: 1990 });
  assert.deepEqual(jpPriceFor(hit, '69 NAVY'), { price: 1990, sale: false, matched: false, low: 1290, high: null });
  assert.deepEqual(jpPriceFor(hit, ''), { price: 1990, sale: false, matched: false, low: 1290, high: null });
  // 宜得利：只有代表價格與價格區間
  const nitori = { variants: [{ color: '', price: 2990, sale: false }], min: 2990, max: 3990 };
  assert.deepEqual(jpPriceFor(nitori, '白色'), { price: 2990, sale: false, matched: false, low: null, high: 3990 });
});

import { ean8Body } from '../search.js';

test('EAN-8 條碼（7 位數貨號＋檢查碼）也找得到', () => {
  assert.equal(ean8Body('85117471'), '8511747');
  assert.equal(ean8Body('85117472'), null); // 檢查碼不對
  assert.equal(ean8Body('8511747'), null);
  const idx2 = buildIndex({ NITORI: { items: [{ brand: 'NITORI', id: '8511747', altIds: [], name: '不留痕雙牙刷架 JP01', price: 69, salePrice: null, maxPrice: 69, url: 'u', category: '', variants: [] }] } });
  const r = search(idx2, '85117471');
  assert.equal(r.mode, 'exact');
  assert.equal(r.jump.matchedId, '8511747');
  assert.equal(search(idx2, '85117472').items.length, 0);
});

test('UNIQLO 吊牌「341-486103」照抄輸入也找得到', () => {
  const idx3 = buildIndex({ UQ: { items: [{ brand: 'UQ', id: '486103', altIds: [], name: 'AIRism棉質條紋圓領T恤(長袖)', price: 590, salePrice: 490, maxPrice: 490, url: 'u', category: '', variants: [] }] } });
  const r = search(idx3, '341-486103');
  assert.equal(r.mode, 'exact');
  assert.equal(r.jump.matchedId, '486103');
  assert.equal(search(idx3, '341-999999').items.length, 0);
});

test('關鍵字：空白分開的詞都要出現（不限順序），簡體也找得到', () => {
  const mk = (id, name, category = '') => ({ brand: 'UQ', id, altIds: [], name, price: 590, salePrice: null, maxPrice: 590, url: 'u', category, variants: [] });
  const idx4 = buildIndex({ UQ: { items: [mk('486103', 'AIRism棉質條紋圓領T恤(長袖)'), mk('111111', '棉質短褲'), mk('222222', '長袖襯衫', '棉質')] } });
  const names = (q) => search(idx4, q).items.map((i) => i.entry.rec.id);
  assert.deepEqual(names('棉質 長袖'), ['486103', '222222']); // 品名都有 > 一個詞只在分類
  assert.deepEqual(names('长袖 棉质'), ['486103', '222222']); // 簡體、順序相反
  assert.deepEqual(names('棉质'), ['111111', '486103', '222222']); // 品名開頭 > 品名包含 > 分類
  assert.deepEqual(names('棉質　短褲'), ['111111']); // 全形空白
  assert.deepEqual(names('airism 长袖'), ['486103']);
});

import { categoryOf, categoryList, browse } from '../search.js';

test('分類：從品名判斷；衣服以外再看官網分類，宜得利用官網分類', () => {
  const c = (name, brand = 'UQ', category = '') => categoryOf(brand, { name, category });
  assert.equal(c('AIRism棉質條紋圓領T恤(長袖)'), '長袖');
  assert.equal(c('Gordon Reid 圓領T恤(短袖)'), '短袖');
  assert.equal(c('UL THERMAWRAP女款化纖JK', 'MB'), '外套');
  assert.equal(c('男寬版直筒牛仔褲'), '長褲');
  assert.equal(c('女燈芯絨短褲'), '短褲');
  assert.equal(c('羽絨背心'), '外套'); // 外套比背心（短袖）優先
  assert.equal(c('PP衣裝盒/橫式/深型/2入', 'MUJI', '聚丙烯收納'), '收納・家具');
  // 逐類檢查時找到的錯誤
  assert.equal(c('男天竺圓領長袖T恤', 'MUJI'), '長袖'); // 「長袖」寫在「T恤」前面
  assert.equal(c('WIC.T BACK LOGO短袖排T', 'MB'), '短袖');
  assert.equal(c('COOL LIGHT T K\'S兒童短抽排T', 'MB'), '短袖');
  assert.equal(c('STAINLESS STEEL SIERRA CUP 400杯', 'MB'), '登山・露營'); // steel 裡的 tee
  assert.equal(c('可替換刷頭的牙刷/白.柔軟刷毛', 'MUJI', '口腔護理'), '美妝・保養');
  assert.equal(c('刷毛帽'), '包・帽・配件');
  assert.equal(c('兒童針織內褲', 'MUJI'), '內衣・內搭');
  assert.equal(c('男丹寧襯衫', 'MUJI'), '長袖'); // 襯衫、毛衣依袖長，沒寫算長袖
  assert.equal(c('男馬杜拉斯格紋短袖襯衫', 'MUJI'), '短袖');
  assert.equal(c('DRY網眼POLO衫'), '短袖');
  assert.equal(c('美麗諾圓領毛衣(長袖)'), '長袖');
  assert.equal(c('棉質多色家居服組(短袖)', 'GU'), '短袖');
  assert.equal(c('男二重紗織家居長褲', 'MUJI'), '長褲');
  assert.equal(c('運動腳踝襪'), '包・帽・配件');
  assert.equal(c('百褶裙'), '裙裝');
  assert.equal(c('AIRism柔滑連身裙'), '洋裝');
  assert.equal(c('冰淇淋店主題別針徽章-四款', 'NIKO'), '其他'); // 不是食品
  assert.equal(c('男起毛針織舒適打褶褲', 'MUJI'), '長褲');
  assert.equal(c('坪林包種茶糖/120g', 'MUJI', '乾貨'), '食品・飲料');
  assert.equal(c('相思木衣帽架', 'MUJI'), '收納・家具');
  assert.equal(c('品牌OLD SMITH純棉2WAY前後兩穿圍裙', 'NIKO'), '包・帽・配件');
  assert.deepEqual(categoryList(buildIndex({ NITORI: { items: [{ brand: 'NITORI', id: '1', altIds: [], name: '枕頭', price: 1, salePrice: null, maxPrice: 1, url: 'u', category: '臥室寢具', variants: [] }] } }), 'NITORI'), [{ name: '臥室寢具', count: 1 }]);
  assert.equal(c('AIRism棉質細肩帶背心'), '背心・無袖');
  assert.equal(c('PUFFTECH 輕暖科技可機洗背心'), '外套');
  assert.equal(c('女輕量羽絨可攜式附帽外套', 'MUJI'), '外套');
  assert.equal(c('棉質無鋼圈美型胸罩(三角杯)'), '內衣・內搭');
  const mk = (id, name) => ({ brand: 'UQ', id, altIds: [], name, price: 590, salePrice: null, maxPrice: 590, url: 'u', category: '', variants: [] });
  const idx5 = buildIndex({ UQ: { items: [mk('1', '連帽外套'), mk('2', '圓領T恤(短袖)'), mk('3', '防風外套'), mk('4', '收納盒')] } });
  assert.deepEqual(categoryList(idx5, 'UQ'), [{ name: '外套', count: 2 }, { name: '短袖', count: 1 }, { name: '收納・家具', count: 1 }]);
  assert.deepEqual(browse(idx5, 'UQ', '外套').items.map((i) => i.entry.rec.id), ['1', '3']);
});

import { jpCompare, variantLabel } from '../search.js';

const tray = () => ({ brand: 'NITORI', id: '2111100008013', altIds: ['2111100008020', '2111100008037'], name: '可機洗防滑托盤', price: 399, salePrice: null, maxPrice: 399, url: 'u', category: '餐廚用品',
  variants: [{ color: '淺褐色', price: 199, salePrice: null, ids: ['2111100008013'] }, { color: '淺褐色', price: 299, salePrice: null, ids: ['2111100008020'] }, { color: '淺褐色', price: 399, salePrice: null, ids: ['2111100008037'] }] });

test('宜得利：日本價格只和同一個編號（尺寸）比', () => {
  const jp = { items: { '2111100008020': { name: 'すべりにくい 木製トレー', url: 'u', variants: [{ color: '', price: 1290, sale: false }], min: 899, max: 1290 } } };
  const rec = tray();
  buildIndex({ NITORI: { items: [rec] } }, { NITORI: jp });
  assert.equal(typicalVariant(rec).price, 299); // 日本有價格的那個編號
  assert.equal(priceSummary(rec).now, 299);
  assert.equal(jpCompare(jp, rec, rec.variants[1]).ok, true);
  assert.deepEqual([jpCompare(jp, rec, rec.variants[2]).ok, jpCompare(jp, rec, rec.variants[2]).why], [false, 'sku']);
  assert.equal(variantLabel(rec, rec.variants[2]), '淺褐色・2111100008037');
  assert.equal(typicalVariant(tray()).price, 199); // 沒有日本價格時用官網主編號
});

test('日本價格差太多（整箱價）就不拿來比', () => {
  const rec = tray();
  const at = (price) => jpCompare({ items: { [rec.id]: { name: '', url: 'u', variants: [{ color: '', price, sale: false }] } } }, rec, rec.variants[0]);
  assert.deepEqual([at(23220).ok, at(23220).why], [false, 'odd']);
  assert.equal(at(899).ok, true);
  assert.equal(jpCompare({ items: {} }, rec, rec.variants[0]), null);
});

test('日文品名、品牌名稱也能搜', () => {
  const rec = (brand, id, name) => ({ brand, id, altIds: [], name, price: 990, salePrice: null, maxPrice: 990, url: 'u', category: '', variants: [] });
  const ix = buildIndex({ UQ: { items: [rec('UQ', '1', '羽絨外套')] }, GU: { items: [rec('GU', '2', '羽絨背心')] } },
    { UQ: { items: { 1: { name: 'ウルトラライトダウンジャケット', url: 'u', variants: [] } } } });
  const ids = (q, b) => search(ix, q, b).items.map((i) => i.entry.rec.id);
  assert.deepEqual(ids('ダウン'), ['1']);
  assert.deepEqual(ids('羽絨'), ['1', '2']);
  assert.deepEqual(ids('GU 羽絨'), ['2']);
  assert.deepEqual(ids('羽絨 uniqlo'), ['1']);
});

test('篩選：日本較便宜、日本省最多', () => {
  const mk = (id) => ({ entry: { rec: { id, price: 100, salePrice: null } } });
  const pct = { a: 0.1, b: -0.2, c: null, d: 0.4 };
  const saving = (e) => pct[e.rec.id];
  const list = ['a', 'b', 'c', 'd'].map(mk);
  const ids = (o) => applyFilters(list, { ...DEFAULT_FILTERS, ...o }, saving).map((x) => x.entry.rec.id);
  assert.deepEqual(ids({ jpOnly: true }), ['a', 'd']);
  assert.deepEqual(ids({ sort: 'save' }), ['d', 'a', 'b', 'c']);
});

test('品名開頭的內部記號拿掉', () => {
  assert.equal(tidyName('◎開放式收納衣櫥 ALNUS2 80'), '開放式收納衣櫥 ALNUS2 80');
  assert.equal(tidyName('◆(網購限定)床架'), '(網購限定)床架');
  assert.equal(tidyName('羽絨外套'), '羽絨外套');
  assert.equal(tidyName('●'), '●');
});
