// 退稅分頁的資料與純邏輯（不碰畫面，方便測試）。說明見 SPEC.md「退稅分頁」。
// 費率是人工查證的，改動時一起更新 CHECKED_AT 與來源；查不到就寫 null，畫面顯示「未確認」，不推測。

export const CHECKED_AT = '2026-12-23';
export const RECHECK_DAYS = 90; // 超過 90 天 → 提醒重新確認

export const SOURCES = {
  mlit: { label: '日本觀光廳：旅客說明', url: 'https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00021.html' },
  customs: { label: '日本海關：機台樓層圖', url: 'https://www.customs.go.jp/kaigairyoko/taxrefund/map.htm' },
  cashjapan: { label: 'Cash Japan 官網', url: 'https://www.cashjapan.com/get-your-refund/' },
  selfrefund: { label: 'Self Tax Refund 官網', url: 'https://www.glory.co.jp/selftaxrefund/' },
  ppih: { label: '唐吉訶德公告', url: 'https://ppih.co.jp/news/pdf/news_261005_refund.pdf' },
  daimaru: { label: '大丸東京店公告', url: 'https://www.daimaru.co.jp/tokyo/service/gaikoku.html' },
  akachan: { label: '阿卡將公告', url: 'https://www.akachan.jp/topics/tax_free_guide/Japanese/' },
  pievat: { label: 'PIE VAT 官網', url: 'https://help.pievat.com/en/articles/17765315' },
  linshibi: { label: '林氏璧：各店手續費', url: 'https://linshibi.com/?p=53059' },
  jpntaxfree: { label: 'JPNTaxFree：店別整理', url: 'https://jpntaxfree.com/ja/shops/' },
  uniqlo: { label: 'JP Tax Refund：引用 UNIQLO 官方頁', url: 'https://jptaxrefund.com/blog/uniqlo-tax-free' },
  beurlife: { label: '樂活的大方：手續費整理', url: 'https://www.beurlife.com/2026/11/japan_tax_refund_fee.html' },
  wells: { label: "Well's：新制懶人包", url: 'https://wellstsai.com/single-page-conclusion/japan-tax-refund-2026.html' },
  couponjp: { label: 'CouponJP：各店手續費', url: 'https://couponjp.com/ja/guide/japan-tax-refund-fees/' },
  alina: { label: '愛琳娜：實測心得', url: 'https://alinalife.tw/japan-taxfree/' },
  gaj: { label: 'Get Around Japan', url: 'https://ch.getaroundjapan.jp/archives/8028' },
};

export const UNSURE = 'unsure';

// 店家 fee：店家手續費占未稅金額的 %；fixed：每筆固定扣的日圓；都沒有＝未確認
// tag：列表上的提醒；approx：數字是概略值；coupon：優惠券清單的 group（用來找品牌圖與最愛）
export const PLATFORMS = [
  { id: 'j', name: 'J-TaxRefund', cash: true,
    facts: [['領款', '信用卡、機場現金、支付寶、微信支付'], ['登記', '掃收據 QR code，購買後約 180 天內'], ['入帳', '數週到約 2 個月'], ['現金機', 'Cash Japan、Self Tax Refund']],
    stores: [
      { id: 'uniqlo', name: 'UNIQLO', fee: 1, approx: true, note: '約 1%（退款的約 10%）', src: 'uniqlo' },
      { id: 'gu', name: 'GU', fee: 1, approx: true, note: '約 1%（退款的約 10%）' },
      { id: 'muji', name: 'MUJI', fee: 1.3, note: '1.3%' },
      { id: 'donki', name: '唐吉訶德', fee: 0, note: '免手續費（官方公告）', src: 'ppih', coupon: 'don-quijote' },
      { id: 'matsukiyo', name: '松本清', fee: 0.33, note: '0.33%', coupon: 'matsukiyo' },
      { id: 'bic', name: 'Bic Camera', fee: 0, note: '免手續費', coupon: 'bic-camera' },
      { id: 'tsuruha', name: '鶴羽藥妝', fee: 0, note: '免手續費', coupon: 'tsuruha-drug' },
      { id: 'sundrug', name: 'SUNDRUG', fee: 0, tag: '依分店', note: '免手續費。有分店用 Global Blue，約 1.56%', coupon: 'sundrug' },
      { id: 'daikoku', name: '大國藥妝', fee: 0, tag: '待確認', note: '免手續費，待確認', coupon: 'ct-daikoku20250102' },
      { id: 'yamada', name: '山田電機', fee: 0, tag: '選 J-TaxRefund', note: '免手續費。結帳時也可選 Ocean，但不能領現金', coupon: 'yamada-denki' },
      { id: 'cocokara', name: 'Cocokara Fine', fee: 0.33, note: '0.33%', coupon: 'cocokara-fine' },
      { id: 'takeya', name: '多慶屋', fee: 0, note: '免手續費', coupon: 'takeya' },
      { id: 'tobu', name: '東武百貨', fee: 1, note: '1%', coupon: 'tobu' },
      { id: 'surugaya', name: '駿河屋', fee: 4, tag: '依分店', note: '4%。有分店用 JPrefund，1.5%' },
    ] },
  { id: 'g', name: 'Global Blue', cash: true,
    facts: [['領款', '信用卡、機場現金、支付寶'], ['登記', '掃單據 QR code，線上填寫'], ['入帳', '信用卡約 3–5 天'], ['現金機', 'Cash Japan。友都八喜 11 家店可先領，需信用卡擔保']],
    stores: [
      { id: 'yodobashi', name: '友都八喜', fee: 2.3, note: '2.3%' },
      { id: 'daimaru', name: '大丸松坂屋', fee: 2.3, note: '最高 2.3%（官方公告）', src: 'daimaru', coupon: 'daimaru-matsuzakaya' },
      { id: 'takashimaya', name: '高島屋', fee: 2.3, note: '稅金的 23%' },
      { id: 'isetan', name: '伊勢丹三越', fee: 2.3, note: '約 2.3%' },
      { id: 'hankyu', name: '阪急百貨', fee: 2.3, note: '2.3%，未稅滿 100 萬日圓會降低' },
      { id: 'edion', name: 'EDION', fixed: 210, note: '每筆固定扣 ¥210', coupon: 'ct-edion20261101' },
    ] },
  { id: 'p', name: 'PIE VAT', cash: false, src: 'pievat',
    facts: [['領款', '信用卡、銀行轉帳、PayPal。提領另扣未稅金額的 0.28–0.36%'], ['登記', '當天在店內用 App 完成，店員確認後再離開'], ['入帳', '提領後最多 15 個工作天'], ['現金機', '不支援']],
    stores: [
      { id: 'montbell', name: 'mont-bell', fee: 3, approx: true, note: '2–3%，以 3% 計' },
      { id: 'mop', name: '三井 Outlet Park', fee: 1.5, tag: '依商場', note: '1.5–3%，以 1.5% 計', coupon: 'ct-MITSUIJP20260701' },
      { id: 'lalaport', name: 'LaLaport', fee: 1.5, tag: '依商場', note: '1.5–3%，以 1.5% 計', coupon: 'ct-MITSUIJP20260701' },
      { id: 's109', name: 'SHIBUYA109', fee: 1.55, tag: '待確認', note: '1.55%，待確認' },
    ] },
  { id: 's', name: 'JPrefund', cash: true,
    facts: [['領款', '信用卡、機場現金、銀行轉帳、Alipay+'], ['登記', '掃店內 QR code，購買後 200 天內'], ['入帳', '信用卡可能超過 1 個月'], ['現金機', 'Cash Japan、Self Tax Refund']],
    stores: [
      { id: '3coins', name: '3COINS', fee: 0.5, approx: true, tag: '待確認', note: '約 0.5%，也有人說每筆扣 ¥320' },
      { id: 'shimamura', name: '思夢樂', fee: 2.5, tag: '依分店', note: '1–2.5%，以 2.5% 計' },
      { id: 'akachan', name: '阿卡將本舖', fee: 1.21, note: '含稅價的 1.1%（官方公告）', src: 'akachan' },
      { id: 'gfo', name: 'GRAND FRONT 大阪', fee: 1.5, note: '1.5%' },
      { id: 'murasaki', name: 'MURASAKI SPORTS', fee: 3, approx: true, note: '2–3%，以 3% 計' },
      { id: 'fancl', name: 'FANCL', fee: 3.5, note: '3.5%' },
      { id: 'welcia', name: 'Welcia', fee: 1.18, tag: '待確認', note: '1.18%，只有一張收據佐證', coupon: 'welcia' },
    ] },
  { id: 'r', name: 'JapanRefund', cash: false,
    facts: [['領款', '信用卡、電子支付'], ['登記', '退稅網頁 refund.jptaxfree.net'], ['入帳', '未確認'], ['現金機', '不支援']],
    stores: [{ id: 'gw', name: 'GLOBAL WORK', note: '手續費還沒查到' }, { id: 'niko', name: 'niko and ...', note: '手續費還沒查到' }] },
  { id: 'o', name: 'Ocean Tax Refund', cash: false,
    facts: [['領款', '退到線上錢包後自行提領，每次至少扣 ¥180'], ['登記', '網頁、LINE 或微信小程式'], ['入帳', '未確認'], ['現金機', '不支援']],
    stores: [
      { id: 'animate', name: 'Animate', fee: 2.1, note: '2.1%' },
    ] },
  { id: UNSURE, name: '退稅公司未確認', cash: null, sub: '結帳時問店員', facts: null,
    stores: [{ id: 'nitori', name: '宜得利' }] },
];

// 這個 App 比價的品牌：預設排在各組最前面
const COMPARE_BRANDS = ['uniqlo', 'gu', 'muji', 'nitori', 'gw', 'niko', 'montbell'];

// 首頁各退稅公司的備註預設值（使用者可在 App 裡改）
export const DEFAULT_NOTES = {
  j: '機場退現金，不用註冊',
  g: '機場退現金，不用註冊',
  p: '要註冊，退信用卡',
  s: '退現金須先在平台登記',
  r: '要註冊，退信用卡',
  o: '要註冊，退信用卡',
};
export const NOTE_MAX = 60;

// saved：{ 平台 id: 文字 }；清空也算使用者的選擇，不會跳回預設
export function noteFor(id, saved) {
  const own = saved && saved[id];
  return typeof own === 'string' ? own.trim() : DEFAULT_NOTES[id] || '';
}

// ---------- 能拿回幾 % ----------

export const CASH_RATE = 0.1; // 機場 Cash Japan：再扣退款的 10%，每筆最低 ¥100、最高 ¥500
export const CASH_MIN = 100;
export const CASH_MAX = 500;

// 稅金能拿回的比例（%，以 10% 稅率商品計）；算不出來回傳 null
export function backPct(store, cash = false) {
  if (typeof store.fee !== 'number') return null;
  return Math.round((100 - store.fee * 10) * (cash ? 1 - CASH_RATE : 1));
}

// 店名 → 店家手續費（給比價頁與購物清單用）；查不到或未確認回傳 null
export function feeOf(shop) {
  const s = PLATFORMS.flatMap((p) => p.stores).find((x) => x.name === shop);
  if (!s || (typeof s.fee !== 'number' && !s.fixed)) return null;
  return { pct: s.fee || 0, fixed: s.fixed || 0, approx: !!s.approx, note: s.note || '' };
}
export const STORE_NAMES = PLATFORMS.flatMap((p) => p.stores.map((s) => s.name));

// 列表上兩欄的文字
export function rateText(platform, store) {
  const pct = (cash) => (store.approx ? '約 ' : '') + backPct(store, cash) + '%';
  const has = backPct(store) != null;
  const card = has ? pct(false) : store.fixed ? `扣 ¥${store.fixed}` : '未確認';
  const cash = platform.cash === false && platform.facts ? '不支援' : has && platform.cash ? pct(true) : store.fixed ? '—' : '未確認';
  return { card, cash, hasCard: has, hasCash: has && !!platform.cash };
}

// 試算：同店同日合計（含稅）→ 折扣、退稅、手續費、實際花費
export function refundCalc({ yen, tax = 10, coupon = 0, fee = 0, cash = false }) {
  const ex = Math.round((yen / (1 + tax / 100)) * (1 - coupon / 100));
  const taxAmt = Math.floor((ex * tax) / 100);
  const pay = ex + taxAmt;
  const ok = ex >= 5000;
  const storeFee = ok ? Math.min(taxAmt, Math.round((ex * fee) / 100)) : 0;
  const left = ok ? taxAmt - storeFee : 0;
  const cashFee = ok && cash ? Math.min(left, Math.max(CASH_MIN, Math.min(CASH_MAX, Math.round(left * CASH_RATE)))) : 0;
  const back = left - cashFee;
  return { ex, taxAmt, pay, ok, storeFee, cashFee, back, net: pay - back, short: Math.max(0, 5000 - ex) };
}

// ---------- 順序 ----------

// 使用者存的順序：去掉已不存在的，新增的補在後面
export function mergeOrder(saved, all) {
  const kept = (Array.isArray(saved) ? saved : []).filter((x, i, a) => all.includes(x) && a.indexOf(x) === i);
  return [...kept, ...all.filter((x) => !kept.includes(x))];
}

// 還沒自己排過時的順序：比價的品牌 → 優惠券「最愛」（照最愛的順序）→ 其他
export function defaultStoreOrder(platform, favs = []) {
  const rank = (s) => {
    const b = COMPARE_BRANDS.indexOf(s.id);
    if (b >= 0) return b;
    const f = s.coupon ? favs.indexOf(s.coupon) : -1;
    return f >= 0 ? 100 + f : 10000;
  };
  return platform.stores.map((s, i) => ({ id: s.id, r: rank(s), i })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.id);
}

// saved：{ groups: [平台 id], stores: { 平台 id: [店家 id] } }；q：搜尋店名或退稅公司
export function arrange(saved, favs = [], q = '') {
  const s = saved || {};
  const key = q.normalize('NFKC').trim().toLowerCase();
  return mergeOrder(s.groups, PLATFORMS.map((p) => p.id)).map((id) => {
    const p = PLATFORMS.find((x) => x.id === id);
    const mine = s.stores && s.stores[id];
    const def = defaultStoreOrder(p, favs);
    const stores = (mine ? mergeOrder(mine, def) : def).map((sid) => p.stores.find((x) => x.id === sid));
    return { platform: p, stores: key && !p.name.toLowerCase().includes(key) ? stores.filter((x) => x.name.toLowerCase().includes(key)) : stores };
  }).filter((g) => g.stores.length);
}

// 把 id 移到第 to 個位置（超出範圍就停在頭尾）
export function moveTo(ids, id, to) {
  const out = ids.filter((x) => x !== id);
  if (out.length === ids.length) return ids;
  out.splice(Math.max(0, Math.min(out.length, to)), 0, id);
  return out;
}

export function needsRecheck(now = new Date()) {
  return now.getTime() - Date.parse(CHECKED_AT) > RECHECK_DAYS * 24 * 60 * 60 * 1000;
}

// ---------- 攻略文字 ----------

export const PHASES = [
  { id: 'buy', name: '購物時', sub: '先付含稅價', warn: '同一張收據只要有一件沒帶出境，整張都不能退。零食和要帶回家的東西分開結帳。', steps: [
    ['同店同日買滿未稅 ¥5,000', '一般商品含稅 ¥5,500，食品含稅 ¥5,400。'],
    ['結帳時出示護照', '說要退稅，照常付含稅價。'],
    ['選好退款方式，登記完再離店', '信用卡、現金等選項每家不同。收據有 QR code 就當場掃。'],
    ['收好收據', '之後查退款進度、領現金可能會用到。']] },
  { id: 'airport', name: '去機場', sub: '託運前過海關', warn: '行李一旦託運就拿不回來。先找海關機台，再去報到櫃檯。', steps: [
    ['護照和退稅商品都帶在身邊', '購買後 90 天內要出境。'],
    ['報到前先找海關退稅機台', '國內線轉國際線時，在最後離境的機場辦。'],
    ['掃描護照，看燈號', '綠燈：完成。紅燈：帶商品到旁邊的海關檢查區。'],
    ['完成後再託運行李', '過了海關，商品就要帶出日本。']] },
  { id: 'money', name: '領退款', sub: '卡片或現金', warn: '綠燈代表海關確認完成，不代表錢已經入帳。', steps: [
    ['選信用卡：回家等入帳', '快的 3–5 天，慢的可能要一兩個月，看退稅公司。'],
    ['選現金：到機場退稅機領', 'Cash Japan 再扣退款的 10%，最低 ¥100、最高 ¥500。'],
    ['核對實拿金額', '退稅公司可能先扣手續費，用「試算」比對。']] },
];

const CJ = 'Cash Japan：支援 J-TaxRefund、Global Blue、JPrefund。扣退款的 10%，最低 ¥100、最高 ¥500。';
const SR = 'Self Tax Refund：支援 J-TaxRefund、JPrefund，官網沒有列出 Global Blue。約扣未稅金額的 1.1%，不滿 ¥100 的尾數不給。';
// kiosk（海關機台）整理自旅客實測；cash（領現金）來自兩家機台的官網
export const AIRPORTS = [
  { name: '成田', kiosk: [['T1', '4F'], ['T2', '3F，A 櫃檯附近'], ['T3', '2F']], cash: [['T1', 'Cash Japan：3F，06:00–23:00\nSelf Tax Refund：4F，06:00–24:00'], ['T2', 'Cash Japan：3F，06:00–23:00\nSelf Tax Refund：3F，06:00–24:00'], ['T3', 'Cash Japan：3F，06:00–22:00']], notes: [CJ, SR] },
  { name: '羽田', kiosk: [['T2', '3F'], ['T3', '3F，電梯附近']], cash: [['T2', 'Self Tax Refund：3F，06:45–隔天 01:30'], ['T3', 'Self Tax Refund：3F，24 小時']], notes: [SR] },
  { name: '關西', kiosk: [['T1', '4F'], ['T2', '1F']], cash: [['T1', 'Cash Japan：3F，07:00–24:00'], ['T2', 'Cash Japan：1F，24 小時']], notes: [CJ] },
  { name: '中部', kiosk: [['T1', '報到區'], ['T2', '報到區']], cash: [['T1', 'Cash Japan：3F，07:00–22:15'], ['T2', 'Cash Japan：2F，24 小時']], notes: [CJ] },
  { name: '福岡', kiosk: [['國際線', '3F']], cash: [['國際線', 'Cash Japan：3F，07:00–21:00']], notes: [CJ] },
  { name: '新千歲', kiosk: [['國際線', '3F，出發大廳窗邊']], cash: [['國際線', 'Cash Japan：3F，07:00–19:30']], notes: [CJ, '晚班機可能領不到。'] },
  { name: '那霸', kiosk: [['國際線', '3F']], cash: [['國際線', 'Self Tax Refund：2F，06:45–21:30']], notes: [SR] },
];

export const FAQS = [
  ['行李已經託運了怎麼辦？', '不能為了退稅把行李拿回來。海關需要看商品時拿不出來，就無法確認。'],
  ['收據裡有東西吃掉或用掉了？', '食品、藥品、化妝品在日本用掉，那張收據就不能退，請到海關櫃檯說明。衣服、電器用過沒關係，有帶出境就好。'],
  ['還需要密封袋嗎？', '不用。新制取消了消耗品的特殊包裝。'],
  ['可以先寄回台灣嗎？', '自己寄回去的不能退，商品要跟著你出境。'],
  ['從國內線轉國際線，在哪裡辦？', '在最後離開日本的那個機場辦。'],
  ['可以用 Visit Japan Web 嗎？', '短期停留的旅客可以，限成田、羽田、關西、中部、福岡、新千歲、那霸，要在出發大廳指定的 Wi-Fi 範圍內操作。'],
  ['10 月 31 日以前買的呢？', '新制只適用 2026 年 11 月 1 日起購買的商品，之前買的照舊制。'],
];
