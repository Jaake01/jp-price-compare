// 使用者自己的資料：設定、購物清單、收藏、看過、最近搜尋。只存在這支手機（localStorage）。
const KEY = { settings: 'jp.settings', bag: 'jp.bag', favs: 'jp.favs', recent: 'jp.recent', searches: 'jp.searches', tips: 'jp.tips' };
const RECENT_MAX = 24;
const SEARCH_MAX = 8;
// 備份只包含這些；優惠券的 GitHub 權杖（coupons.source）不匯出
const BACKUP_KEYS = [...Object.values(KEY), 'coupons.favs', 'refund.order', 'refund.notes', 'refund.steps'];
export const APP_ID = 'jp-price-compare';

export const DEFAULT_SETTINGS = {
  theme: 'auto',      // auto／light／dark
  rate: null,         // 自訂匯率（1 日圓 = ? 台幣）；null 用每日參考匯率
  cardFee: 0,         // 海外刷卡手續費 %
  deductFee: true,    // 退稅先扣店家手續費
  budget: 0,          // 購物預算（台幣），0 = 不設定
};

export function lsGet(key, fallback) {
  try { const v = localStorage.getItem(key); return (v && JSON.parse(v)) || fallback; } catch (e) { return fallback; }
}
export function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; /* 私密模式等：這次有效 */ }
}

const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
const str = (v, max = 200) => String(v ?? '').slice(0, max);
const arr = (v) => (Array.isArray(v) ? v : []);

// 讀進來的資料一律整理過（可能來自舊版本或匯入的備份）
export function cleanSettings(s) {
  const x = { ...DEFAULT_SETTINGS, ...(s && typeof s === 'object' ? s : {}) };
  return {
    theme: ['auto', 'light', 'dark'].includes(x.theme) ? x.theme : 'auto',
    rate: x.rate ? num(x.rate, 0.05, 1, null) : null,
    cardFee: num(x.cardFee, 0, 10, 0),
    deductFee: x.deductFee !== false,
    budget: Math.round(num(x.budget, 0, 1e8, 0)),
  };
}
const imgUrl = (v) => (/^https:\/\//.test(v || '') ? str(v, 600) : '');
export function cleanItem(x) {
  if (!x || typeof x !== 'object' || !str(x.name).trim()) return null;
  return {
    uid: str(x.uid, 40) || newUid(), key: x.key ? str(x.key, 60) : null, name: str(x.name, 120), image: imgUrl(x.image),
    store: str(x.store, 40) || '其他店家', sku: str(x.sku, 40), color: str(x.color, 60),
    jpy: Math.round(num(x.jpy, 0, 1e8, 0)), tax: Number(x.tax) === 8 ? 8 : 10, qty: Math.round(num(x.qty, 1, 99, 1)),
    tw: x.tw ? Math.round(num(x.tw, 0, 1e8, 0)) || null : null, done: x.done === true,
  };
}
function cleanFav(x) {
  if (!x || typeof x !== 'object' || !x.key) return null;
  return { key: str(x.key, 60), name: str(x.name, 120), image: imgUrl(x.image), tw: Math.round(num(x.tw, 0, 1e8, 0)), at: str(x.at, 30) };
}
export const newUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const store = {};
export function load() {
  store.settings = cleanSettings(lsGet(KEY.settings, null));
  store.bag = arr(lsGet(KEY.bag, [])).map(cleanItem).filter(Boolean);
  store.favs = arr(lsGet(KEY.favs, [])).map(cleanFav).filter(Boolean);
  store.recent = arr(lsGet(KEY.recent, [])).map((x) => str(x, 60)).filter(Boolean);
  store.searches = arr(lsGet(KEY.searches, [])).map((x) => str(x, 40)).filter(Boolean);
  store.tips = lsGet(KEY.tips, {}); // 關掉過的提示
}
load();
const save = (k) => lsSet(KEY[k], store[k]);

export function setSettings(patch) { store.settings = cleanSettings({ ...store.settings, ...patch }); save('settings'); }
export function hideTip(id) { store.tips = { ...store.tips, [id]: true }; save('tips'); }

// ---------- 購物清單 ----------

export function addToBag(x) {
  const it = cleanItem({ ...x, uid: newUid() });
  if (!it) return null;
  // 同一件、同顏色、同價格再加一次 → 數量加一
  const same = it.key && store.bag.find((b) => b.key === it.key && b.sku === it.sku && b.color === it.color && b.jpy === it.jpy && b.tax === it.tax && !b.done);
  if (same) same.qty = Math.min(99, same.qty + it.qty);
  else store.bag.push(it);
  save('bag');
  return same || it;
}
export function updateBag(uid, patch) {
  store.bag = store.bag.map((x) => (x.uid === uid ? cleanItem({ ...x, ...patch }) || x : x));
  save('bag');
}
export function removeFromBag(uid) {
  const i = store.bag.findIndex((x) => x.uid === uid);
  if (i < 0) return null;
  const [it] = store.bag.splice(i, 1);
  save('bag');
  return { it, i };
}
export function restoreToBag({ it, i }) { store.bag.splice(i, 0, it); save('bag'); }
export function setBag(list) { store.bag = list; save('bag'); }

// ---------- 收藏、看過、搜尋 ----------

export const isFav = (key) => store.favs.some((f) => f.key === key);
export function toggleFav(key, snap) {
  if (isFav(key)) store.favs = store.favs.filter((f) => f.key !== key);
  else store.favs = [cleanFav({ ...snap, key, at: new Date().toISOString() }), ...store.favs];
  save('favs');
  return isFav(key);
}
export function pushRecent(key) {
  store.recent = [key, ...store.recent.filter((x) => x !== key)].slice(0, RECENT_MAX);
  save('recent');
}
export function clearRecent() { store.recent = []; save('recent'); }
export function pushSearch(q) {
  const s = q.trim().slice(0, 40);
  if (s.length < 2) return;
  store.searches = [s, ...store.searches.filter((x) => x !== s)].slice(0, SEARCH_MAX);
  save('searches');
}
export function clearSearches() { store.searches = []; save('searches'); }

// ---------- 備份 ----------

export function exportBackup() {
  const data = {};
  for (const k of BACKUP_KEYS) { const v = lsGet(k, null); if (v != null) data[k] = v; }
  return JSON.stringify({ app: APP_ID, version: 1, exportedAt: new Date().toISOString(), data });
}
// 只還原認得的欄位；回傳還原了幾項
export function importBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { throw new Error('這不是備份檔'); }
  if (!j || j.app !== APP_ID || !j.data || typeof j.data !== 'object') throw new Error('這不是日牌比價的備份檔');
  let n = 0;
  for (const k of BACKUP_KEYS) if (Object.hasOwn(j.data, k) && lsSet(k, j.data[k])) n += 1;
  load();
  return n;
}
