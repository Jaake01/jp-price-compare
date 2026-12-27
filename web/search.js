// 搜尋（SPEC「搜尋框」）。純函式，方便測試。
import { T2S_PAIRS } from './t2s.js';

const DASHES = /[\s\-‐‑‒–—―]/g;

// 全形轉半形、轉小寫、去掉空白與連字號
export function normalize(s) {
  return String(s || '').normalize('NFKC').toLowerCase().replace(DASHES, '');
}

// 關鍵字比對用：繁體字轉成簡體，讓「棉质」也能找到「棉質」
let t2s = null;
export function fold(s) {
  if (!t2s) {
    t2s = new Map();
    for (let i = 0; i + 1 < T2S_PAIRS.length; i += 2) t2s.set(T2S_PAIRS[i], T2S_PAIRS[i + 1]);
  }
  let out = '';
  for (const ch of normalize(s)) out += t2s.get(ch) || ch;
  return out;
}

// 關鍵字以空白分成多個詞，每個詞都要出現（不限順序）
function keywords(query) {
  return String(query || '').normalize('NFKC').split(/[\s　]+/).map(fold).filter(Boolean);
}

// 服飾分類：從品名判斷（各官網的分類不一致，GLOBAL WORK、niko、mont-bell 沒有分類）。
// 由上往下比對，先比對較特定的分類。宜得利直接用官網分類。
const CATEGORY_RULES = [
  // 先排除家居用品、明顯的配件（「包種茶糖」「衣帽架」「便當袋」「針織毛帽」「圍裙」不算衣服）
  ['其他', '睡袋|帳篷|沙發|架|收納|便當|靠枕|抱枕|枕|隨行杯|馬克杯|杯子|cup|鍋|碗|盤|筷|牙刷|椅|燈(?!芯|心)|零件|茶糖|茶包|咖啡|水壺|保溫|洗劑|清潔|補充|活頁|筆記本|衛生紙|面紙|洗衣|橡膠手套|檔案|速食|床包|鞋拔|美容|護髮|潤絲|洗髮|乳液|化妝|面膜|寵物|垃圾|高湯|床墊|冷凍|裝飾|擺飾|桌遊|玩具'],
  ['包・帽・配件', '(?<!連|附)帽(?!t)|手套|圍裙|圍巾|鞋|靴|吊飾|鑰匙圈|耳環|項鍊'],
  ['洋裝', '洋裝|連身裙|連衣裙|連身褲|吊帶褲'],
  ['外套', '外套|夾克|大衣|風衣|羽絨|派克|parka|blouson|防風|雨衣|雪衣|鋪棉|jk|jacket|(輕暖|刷毛|padded|保暖|搖粒絨).*背心'],
  ['內衣・內搭', '內衣|內褲|(?<!附)內搭|bra|胸罩|發熱衣|heattech|四角褲|三角褲|貼身|brief'],
  ['包・帽・配件', '襪'],
  ['裙裝', '裙'],
  ['短褲', '短褲|五分褲|七分褲'],
  ['長褲', '褲'],
  ['背心・無袖', '背心|無袖|細肩帶|坦克'],
  // 品名寫明袖長的先判斷；七分袖以上算長袖、五分袖以下算短袖
  ['長袖', '長袖|七分袖|7分袖|八分袖|8分袖|九分袖|9分袖|長t|長抽|l/s'],
  ['短袖', '短袖|五分袖|5分袖|法式袖|短t|短排t|短抽'],
  // 沒寫袖長：UNIQLO、GU、MUJI 的長袖 T 恤都會寫「長袖」，沒寫的 T 恤、POLO 衫是短袖；
  // 襯衫、毛衣、針織衫、休閒上衣、連帽上衣多為長袖
  ['短袖', 't恤|polo'],
  ['長袖', '衛衣|帽t|連帽|大學t|套頭|套衫|pullover|上衣|排t|襯衫|罩衫|毛衣|針織|開襟|羊毛衫|喀什米爾'],
  ['包・帽・配件', '包(?!入|種|裝|覆)|圍巾|披巾|絲巾|方巾|皮帶|腰帶|傘|領帶|頭巾|髮圈|髮夾|髮帶|髮飾|髮梳|口罩|項鍊|頸鍊|手鏈|手鍊|戒指|耳環|眼鏡|吊飾|(?<!口|保鮮|夾鏈|垃圾)袋'],
];
// 衣服以外的商品（上面判斷為「其他」的）：先看官網分類，看不出來再看品名
const GOODS_RULES = [
  ['包・帽・配件', '^(手套|圍巾|帽子|髮飾|襪)|腳鍊|袖套|耳罩'],
  ['家電・3C', '手機|iphone|airpods|apple ?watch|時鐘|壁鐘|手錶|音響|喇叭|風扇|家電|燈具|檯燈|充電|電器'],
  ['美妝・保養', '保養|彩妝|化妝|整髮|卸|洗髮|潤髮|沐浴|洗手乳|美容|面膜|乳液|精油|芬香|香氛|線香|蠟燭|香水|香皂|護手|唇|指甲|除毛|棉棒|口腔|牙刷|牙膏|衛生用品|身體護理|防曬|刮鬍'],
  ['文具・手帳', '文具|事務|筆|紙膠帶|資料夾|檔案|活頁|年曆|月曆|行事曆|手帳|便條|便利貼|印章|剪刀|信封|明信片|貼紙|桌上用品|桌遊|卡片|膠帶|橡皮|尺/'],
  ['餐廚用品', '食器|餐具|筷|杯|碗|盤(?!子腳)|鍋|調理|廚|水壺|茶壺|保溫|保冷|保存容器|便當|刀|叉|匙|砧板|瀝水|烘焙|隔熱|杯墊|餐墊'],
  ['食品・飲料', '食品|點心|巧克力|餅乾|糖|茶(?!几)|咖啡|乾貨|火鍋|冰淇淋|果乾|果凍|果子|罐頭|調味|飲料|沖泡|烏龍麵|拉麵|湯包|醬料|送貨|冷凍|咖哩|料理包|零食|起司|堅果|海苔|蛋糕|輕食|麵包|炊飯|^(米|湯|麵|配菜|啤酒|酒|義大利麵)$|料理元素'],
  ['寢具・布品', '棉被|床包|枕|被套|床墊(?!架)|毛毯|毯|抱枕|靠墊|坐墊|椅墊|毛巾|浴巾|方巾|手巾|手帕|保潔墊|窗簾|門簾|地毯|地墊|踏墊|睡袋|懶骨頭|沙發套|桌布|拖鞋'],
  ['清潔・衛浴', '掃除|清潔|洗滌|洗衣|衛浴|浴室|浴用|垃圾|抹布|掃把|衛生紙|面紙|衣架|曬衣|馬桶|洗劑|衣物保養'],
  ['收納・家具', '收納|家具|沙發|床|桌|椅|凳|櫃|架|盒|箱|籃|層板|抽屜|容器'],
  ['玩具・擺飾', '玩具|玩偶|娃娃|公仔|擺飾|裝飾|聖誕|花瓶|相框|模型|吊飾|造型|海報|園藝|盆|植物|寵物'],
];
export const OUTDOOR = '登山・露營';
// 畫面上的排列順序（和上面的比對順序不同）
export const CATEGORY_ORDER = ['外套', '短袖', '長袖', '長褲', '短褲', '裙裝', '洋裝', '背心・無袖', '內衣・內搭', '包・帽・配件',
  OUTDOOR, '收納・家具', '寢具・布品', '餐廚用品', '食品・飲料', '美妝・保養', '文具・手帳', '清潔・衛浴', '家電・3C', '玩具・擺飾', '其他'];
let categoryRules = null;
let goodsRules = null;

export function categoryOf(brand, rec) {
  if (brand === 'NITORI') return rec.category || '其他';
  const compile = (rules) => rules.map(([c, rx]) => [c, new RegExp(fold(rx))]);
  if (!categoryRules) { categoryRules = compile(CATEGORY_RULES); goodsRules = compile(GOODS_RULES); }
  const name = fold(rec.name);
  const hit = (rules, text) => { const r = rules.find(([, rx]) => rx.test(text)); return r ? r[0] : null; };
  const wear = hit(categoryRules, name);
  if (wear && wear !== '其他') return wear;
  if (brand === 'MB') return OUTDOOR;
  // 只有 MUJI 賣食品；niko and ... 的「冰淇淋店主題徽章」「湯姆貓聯名」不是食品
  const rules = brand === 'MUJI' ? goodsRules : goodsRules.filter(([c]) => c !== '食品・飲料');
  return hit(rules, fold(rec.category)) || hit(rules, name) || '其他';
}

// 某品牌的分類與件數。服飾品牌依固定順序；宜得利用官網分類，件數多的在前
export function categoryList(index, brand) {
  const count = new Map();
  for (const e of index.entries) if (e.brand === brand) count.set(e.kind, (count.get(e.kind) || 0) + 1);
  const list = [...count].map(([name, n]) => ({ name, count: n }));
  const last = (c) => (c.name === '其他' ? 1 : 0);
  if (brand === 'NITORI') return list.sort((a, b) => last(a) - last(b) || b.count - a.count);
  return list.sort((a, b) => CATEGORY_ORDER.indexOf(a.name) - CATEGORY_ORDER.indexOf(b.name));
}

export function browse(index, brand, kind) {
  const items = index.entries.filter((e) => e.brand === brand && e.kind === kind).map((entry) => ({ entry, matchedId: null }));
  return { mode: 'browse', q: '', items };
}

const BRAND_ALIAS = Object.fromEntries(Object.entries({
  UQ: ['uniqlo', 'uq', '優衣庫'], GU: ['gu'], MUJI: ['muji', '無印', '無印良品'], NITORI: ['nitori', '宜得利'],
  GW: ['globalwork', 'gw'], NIKO: ['niko', 'nikoand'], MB: ['montbell', 'mb'],
}).flatMap(([b, names]) => names.map((n) => [fold(n), b])));

export function isNumeric(q) {
  return /^\d+$/.test(q);
}

// 目前售價（有特價用特價）
export const nowPrice = (v) => (v.salePrice != null ? v.salePrice : v.price);

// jpData：{ 品牌: 日本官網資料 }。日文品名也能搜；宜得利另外記下日本官網價格對應的那個編號（mainSku）
// 官網品名開頭的內部記號（◎◆●◉）拿掉
export const tidyName = (s) => String(s || '').replace(/^[◎◆◇●◉○★☆■□\s]+/, '') || String(s || '');

export function buildIndex(datasets, jpData = {}) {
  const entries = [];
  const byId = new Map();
  for (const [brand, data] of Object.entries(datasets)) {
    for (const rec of (data && data.items) || []) {
      const ids = new Set([rec.id, ...(rec.altIds || []), ...(rec.variants || []).flatMap((v) => v.ids || [])].map(normalize));
      rec.name = tidyName(rec.name);
      const key = jpKey(jpData[brand], rec);
      if (key && brand === 'NITORI') rec.mainSku = key;
      const e = { brand, rec, ids: [...ids], name: fold(rec.name), cat: fold(rec.category), kind: categoryOf(brand, rec),
        jname: key ? fold(jpData[brand].items[key].name) : '' };
      entries.push(e);
      for (const id of ids) {
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(e);
      }
    }
  }
  return { entries, byId };
}

/**
 * 回傳 { mode, q, items: [{entry, matchedId}], ambiguous, jump }
 * mode：empty | exact | prefix | text
 * jump：完全吻合只有 1 件、且沒有更長的編號以它開頭時，直接打開的那件
 */
// EAN-8 條碼 = 7 位數 + 檢查碼。宜得利標籤的條碼就是 7 位數貨號加檢查碼
export function ean8Body(q) {
  if (!/^\d{8}$/.test(q)) return null;
  const d = [...q].map(Number);
  const sum = d.slice(0, 7).reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === d[7] ? q.slice(0, 7) : null;
}

export function search(index, query, brand = 'ALL') {
  let q = normalize(query);
  if (!q) return { mode: 'empty', q, items: [] };
  if (isNumeric(q)) {
    // 掃到 8 位數條碼查不到時，改用去掉檢查碼的 7 位數貨號
    const body = ean8Body(q);
    if (body && !index.byId.has(q) && index.byId.has(body)) q = body;
    // UNIQLO、GU 吊牌印「341-486103」（部門－商品編號），照抄輸入時改用後 6 位
    if (/^\d{9}$/.test(q) && !index.byId.has(q) && index.byId.has(q.slice(3))) q = q.slice(3);
    const exact = index.byId.get(q) || [];
    const prefix = [];
    for (const e of index.entries) {
      const id = e.ids.find((i) => i.startsWith(q) && i !== q);
      if (id && !exact.includes(e)) prefix.push({ entry: e, matchedId: id });
    }
    if (exact.length) {
      const items = exact.map((e) => ({ entry: e, matchedId: q }));
      const ambiguous = new Set(exact.map((e) => e.brand)).size > 1;
      const jump = exact.length === 1 && prefix.length === 0 ? items[0] : null;
      return { mode: 'exact', q, items, ambiguous, jump };
    }
    prefix.sort((a, b) => a.matchedId.length - b.matchedId.length || a.matchedId.localeCompare(b.matchedId));
    return { mode: 'prefix', q, items: prefix };
  }
  // 相關度：全部詞都在品名且品名以第一個詞開頭 > 全部詞都在品名 > 有詞只出現在分類
  // 「uniqlo 羽絨」：關鍵字裡有品牌名稱就只找那個品牌
  let words = keywords(query);
  if (brand === 'ALL' && words.length > 1) {
    const i = words.findIndex((w) => BRAND_ALIAS[w]);
    if (i >= 0) { brand = BRAND_ALIAS[words[i]]; words = words.filter((_, n) => n !== i); }
  }
  const ranked = [];
  for (const e of index.entries) {
    if (brand !== 'ALL' && e.brand !== brand) continue;
    let rank = -1;
    if (words.every((w) => e.name.includes(w))) rank = e.name.startsWith(words[0]) ? 0 : 1;
    else if (words.every((w) => e.name.includes(w) || e.cat.includes(w))) rank = 2;
    else if (e.jname && words.every((w) => e.jname.includes(w))) rank = 3;
    if (rank >= 0) ranked.push({ rank, entry: e });
  }
  ranked.sort((a, b) => a.rank - b.rank);
  return { mode: 'text', q, items: ranked.map((r) => ({ entry: r.entry, matchedId: null })) };
}

// 代表價格的顏色：最多顏色共用的售價（少數出清色不會拉低整件商品）；同樣多時取較高價
// 宜得利的「款式」多半是尺寸不同，用官網主編號（或日本官網有價格的那個編號），才不會拿大尺寸和小尺寸比
export function typicalVariant(rec) {
  const vs = rec.variants || [];
  if (!vs.length) return null;
  if (rec.brand === 'NITORI') {
    const sku = rec.mainSku || rec.id;
    return vs.find((v) => (v.ids || []).includes(sku)) || vs[0];
  }
  const count = new Map();
  for (const v of vs) count.set(nowPrice(v), (count.get(nowPrice(v)) || 0) + 1);
  let best = null;
  for (const [p, n] of count) if (!best || n > best.n || (n === best.n && p > best.p)) best = { p, n };
  return vs.find((v) => nowPrice(v) === best.p);
}

// 列表顯示用：代表價格＋其他顏色的最低／最高價。沒有各色資料時用整件商品的價格
export function priceSummary(rec) {
  const t = typicalVariant(rec);
  if (!t) return { now: nowPrice(rec), price: rec.price, sale: rec.salePrice != null, low: null, high: null, lowSale: false };
  const now = nowPrice(t);
  const others = rec.variants.map(nowPrice);
  const low = Math.min(...others), high = Math.max(...others);
  const lowSale = low < now && rec.variants.some((v) => v.salePrice != null && nowPrice(v) === low);
  return { now, price: t.price, sale: t.salePrice != null, low: low < now ? low : null, high: high > now ? high : null, lowSale };
}

// 詳細頁預設選的顏色：搜尋的編號所在的顏色；否則選代表價格的顏色（和列表顯示一致）
export function defaultVariant(rec, matchedId) {
  const vs = rec.variants || [];
  if (!vs.length) return null;
  if (matchedId) {
    const hit = vs.find((v) => (v.ids || []).map(normalize).includes(matchedId));
    if (hit) return hit;
  }
  return typicalVariant(rec);
}

// 顏色之間價格是否不同
export function hasPriceSpread(rec) {
  const set = new Set((rec.variants || []).map((v) => nowPrice(v) + '/' + v.price));
  return set.size > 1;
}

// 款式按鈕上的名稱：同色有好幾個（宜得利的不同尺寸）時補上編號，才分得出來
export function variantLabel(rec, v) {
  const name = v.color || '款式';
  const same = rec.variants.filter((x) => (x.color || '款式') === name).length > 1;
  const id = (v.ids || [])[0];
  return same && id ? `${name}・${id}` : v.color || `款式 ${rec.variants.indexOf(v) + 1}`;
}

// 篩選與排序（只用在關鍵字搜尋）。opts：{ audience: 'ALL'|'女'|'男'|'童'|'嬰', saleOnly, sort: 'rel'|'price_asc'|'price_desc'|'discount'|'save', jpOnly }
// saving(entry)：日本退稅後比台灣便宜的比例（0.3 = 便宜 30%），沒有日本價格時回傳 null
export const DEFAULT_FILTERS = { audience: 'ALL', saleOnly: false, jpOnly: false, sort: 'rel' };

export function filtersActive(opts) {
  return opts.audience !== 'ALL' || opts.saleOnly || !!opts.jpOnly || opts.sort !== 'rel';
}

// 排序用代表價格；「只看特價」仍是任一顏色特價就算
const recNow = (rec) => priceSummary(rec).now;
const discount = (rec) => { const s = priceSummary(rec); return s.price ? 1 - s.now / s.price : 0; };

export function applyFilters(items, opts, saving = () => null) {
  let out = items;
  if (opts.audience !== 'ALL') out = out.filter(({ entry }) => (entry.rec.audience || []).includes(opts.audience));
  if (opts.saleOnly) out = out.filter(({ entry }) => entry.rec.salePrice != null);
  if (opts.jpOnly) out = out.filter(({ entry }) => saving(entry) > 0);
  const save = ({ entry }) => { const x = saving(entry); return x == null ? -Infinity : x; };
  const by = {
    save: (a, b) => { const x = save(a), y = save(b); return x === y ? 0 : y - x; },
    price_asc: (a, b) => recNow(a.entry.rec) - recNow(b.entry.rec),
    price_desc: (a, b) => recNow(b.entry.rec) - recNow(a.entry.rec),
    discount: (a, b) => discount(b.entry.rec) - discount(a.entry.rec),
  }[opts.sort];
  return by ? [...out].sort(by) : out; // sort 是穩定排序，同價時保留相關度順序
}

// 日本官網價格。jpData：{ items: { 編號: { name, url, variants: [{ color, price, sale }] } } }
// 用台灣商品的編號找；顏色代碼（例如「57 OLIVE」的 57）相同就用該色價格，否則用最多顏色共用的價格
export function jpKey(jpData, rec, ids = []) {
  const items = jpData && jpData.items;
  if (!items) return null;
  for (const id of [...ids, rec.id, ...(rec.altIds || [])]) if (items[id]) return id;
  return null;
}

export function findJp(jpData, rec, ids = []) {
  const key = jpKey(jpData, rec, ids);
  return key ? jpData.items[key] : null;
}

// 日本官網價能不能直接拿來和這個款式比。回傳 null（日本沒有）或
// { jp, price, sale, low, high, ok, why }；ok 為 false 時不能算價差：
//   why 'sku'：日本價格是另一個尺寸／款式的；'odd'：價格差太多，多半是整箱或整組的價格
const ODD_RATE = 0.2; // 只用來判斷離不離譜，不用精確匯率
export function jpCompare(jpData, rec, variant) {
  const key = jpKey(jpData, rec, (variant && variant.ids) || []);
  if (!key) return null;
  const jp = jpData.items[key];
  const p = jpPriceFor(jp, variant && variant.color);
  if (!p) return null;
  let why = null;
  if (rec.brand === 'NITORI' && variant && !(variant.ids || []).includes(key)) why = 'sku';
  else {
    const ratio = (p.price * ODD_RATE) / ((variant || rec).price || 1);
    if (ratio > 2.5 || ratio < 0.12) why = 'odd';
  }
  return { ...p, jp, key, ok: !why, why };
}

export function jpPriceFor(jp, color) {
  const vs = jp.variants || [];
  if (!vs.length) return null;
  const code = (color || '').split(' ')[0];
  const match = code ? vs.find((v) => v.color.split(' ')[0] === code) : null;
  let pick = match;
  if (!pick) {
    const count = new Map();
    for (const v of vs) count.set(v.price, (count.get(v.price) || 0) + 1);
    let best = null;
    for (const [p, n] of count) if (!best || n > best.n || (n === best.n && p > best.p)) best = { p, n };
    pick = vs.find((v) => v.price === best.p);
  }
  const prices = vs.map((v) => v.price).concat([jp.min, jp.max].filter((x) => x != null)); // 宜得利只有價格區間
  const low = Math.min(...prices), high = Math.max(...prices);
  return { price: pick.price, sale: pick.sale, matched: !!match,
    low: low < pick.price ? low : null, high: high > pick.price ? high : null };
}
