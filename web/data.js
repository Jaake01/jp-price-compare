// 商品資料：先用手機裡的快取，背景只下載有變的檔案。也負責日本價格、匯率與價差。
import { buildIndex, jpCompare, typicalVariant, nowPrice, normalize } from './search.js';
import { calc } from './calc.js';
import { feeOf } from './refund-data.js';
import { store } from './store.js';

export const BRANDS = ['UQ', 'GU', 'MUJI', 'NITORI', 'GW', 'NIKO', 'MB'];
export const LABEL = { UQ: 'UNIQLO', GU: 'GU', MUJI: 'MUJI', NITORI: '宜得利', GW: 'GLOBAL WORK', NIKO: 'niko and ...', MB: 'mont-bell' };
export const JP_BRANDS = ['UQ', 'GU', 'NITORI']; // 有日本官網價格的品牌
const FILES = {
  FX: 'fx', UQ: 'uq', GU: 'gu', MUJI: 'muji', NITORI: 'nitori', GW: 'gw', NIKO: 'niko', MB: 'montbell',
  UQ_JP: 'uq_jp', GU_JP: 'gu_jp', NITORI_JP: 'nitori_jp', // 日本官網價格
};
const DATA_CACHE = 'data-v1';
const INDEX = 'data/index.json'; // 各檔案的內容雜湊（crawler/site.py 產生）
const STALE_MS = 3 * 24 * 60 * 60 * 1000; // 超過 3 天未更新 → 資料可能過期
const path = (name) => `data/${name}.json`;

export const db = { data: {}, index: buildIndex({}), loaded: false, loading: false, progress: null, error: false, checkedAt: null };

const openCache = async () => { try { return 'caches' in window ? await caches.open(DATA_CACHE) : null; } catch (e) { return null; } };

export async function readCache() {
  const cache = await openCache();
  if (!cache) return;
  await Promise.all(Object.entries(FILES).map(async ([k, name]) => {
    try { const res = await cache.match(path(name)); if (res) db.data[k] = await res.json(); } catch (e) { /* 壞掉的快取就重新下載 */ }
  }));
  rebuild();
}

// 回傳有沒有更新。onProgress：第一次下載時顯示進度
export async function refresh(onProgress = () => {}) {
  if (db.loading) return false;
  db.loading = true;
  db.error = false;
  const cache = await openCache();
  let have = {}, latest = null, changed = false;
  try { const r = cache && await cache.match(INDEX); if (r) have = (await r.json()).files || {}; } catch (e) { /* 沒有就全部重抓 */ }
  try {
    const r = await fetch(INDEX, { cache: 'no-store' });
    if (r.ok) latest = (await r.json()).files;
  } catch (e) { db.error = true; }
  if (!db.error) {
    const need = Object.entries(FILES).filter(([k, name]) => !latest || (latest[name] && (!db.data[k] || (have[name] || {}).v !== latest[name].v)));
    let done = 0;
    db.progress = { done, total: need.length };
    await Promise.all(need.map(async ([k, name]) => {
      try {
        const v = latest && latest[name].v;
        const res = await fetch(path(name) + (v ? `?v=${v}` : ''), { cache: v ? 'default' : 'no-cache' });
        if (res.ok) {
          const copy = res.clone();
          const json = await res.json();
          if (v || !db.data[k] || db.data[k].updatedAt !== json.updatedAt) { db.data[k] = json; changed = true; }
          if (cache) { try { await cache.put(path(name), copy); if (v) have[name] = latest[name]; } catch (e) { /* 空間不足：這次照用 */ } }
        }
      } catch (e) { db.error = true; /* 斷線：沿用快取，下次再補 */ }
      db.progress = { done: ++done, total: need.length };
      onProgress();
    }));
    if (cache && latest) { try { await cache.put(INDEX, new Response(JSON.stringify({ files: have }))); } catch (e) { /* ignore */ } }
    if (!db.error) db.checkedAt = new Date();
  }
  if (changed) rebuild();
  db.loading = false;
  db.progress = null;
  return changed;
}

function rebuild() {
  const pick = (suffix) => Object.fromEntries(BRANDS.map((b) => [b, db.data[b + suffix]]));
  db.index = buildIndex(pick(''), pick('_JP'));
  db.loaded = db.index.entries.length > 0;
  db.keys = new Map(db.index.entries.map((e) => [keyOf(e.rec), e]));
  saveCache = null;
}

// ---------- 查商品 ----------

export const keyOf = (rec) => `${rec.brand}:${rec.id}`;
export const byKey = (key) => (db.keys && db.keys.get(key)) || null;
export function findEntry(brand, id) {
  const hit = byKey(`${brand}:${id}`);
  return hit || (db.index.byId.get(normalize(id)) || []).find((e) => e.brand === brand) || null;
}

export const isStale = (iso) => !iso || Date.now() - new Date(iso).getTime() > STALE_MS;
export const staleBrands = () => BRANDS.filter((b) => db.data[b] && isStale(db.data[b].updatedAt));

// ---------- 匯率與價差 ----------

export function rate() {
  return store.settings.rate || (db.data.FX && db.data.FX.rate) || 0;
}
export function rateText() {
  if (store.settings.rate) return `自訂匯率 ${store.settings.rate}`;
  const fx = db.data.FX;
  return fx ? `參考匯率 ${fx.rate.toFixed(4)}・${fx.date.slice(5).replace('-', '/')}` : '尚無匯率資料';
}
// 某家店的計算參數（店名用畫面上的名稱）
export function money(shop) {
  const s = store.settings;
  const f = s.deductFee ? feeOf(shop) : null;
  return { rate: rate(), cardPct: s.cardFee, feePct: (f && f.pct) || 0, feeFixed: (f && f.fixed) || 0 };
}

export const jpOf = (rec, variant) => jpCompare(db.data[rec.brand + '_JP'], rec, variant);

// 退稅後比台灣便宜多少：{ pct（0.3 = 便宜 30%）, twd, jpy, after }；沒有可比的日本價格時為 null
let saveCache = null;
export function saving(entry) {
  const m = money(LABEL[entry.brand]);
  const sig = `${m.rate}|${m.cardPct}|${store.settings.deductFee}`;
  if (!saveCache || saveCache.sig !== sig) saveCache = { sig, map: new Map() };
  if (saveCache.map.has(entry)) return saveCache.map.get(entry);
  let out = null;
  if (m.rate) {
    const v = typicalVariant(entry.rec);
    const jp = jpOf(entry.rec, v);
    if (jp && jp.ok) {
      const tw = nowPrice(v || entry.rec);
      const c = calc(jp.price, 10, m.rate, tw, m);
      out = { pct: tw ? c.diff / tw : 0, twd: c.diff, jpy: jp.price, after: c.refund };
    }
  }
  saveCache.map.set(entry, out);
  return out;
}
export const savingPct = (entry) => { const s = saving(entry); return s ? s.pct : null; };

// 日本買最划算：省的金額和比例都要夠，同品牌同分類最多兩件，避免整排都是襪子
export function deals(limit = 12, brand = null) {
  const list = [];
  for (const e of db.index.entries) {
    if (!JP_BRANDS.includes(e.brand) || (brand && e.brand !== brand)) continue;
    const s = saving(e);
    if (s && s.pct >= 0.25 && s.twd >= 200) list.push({ e, score: s.pct * Math.log10(s.twd) });
  }
  list.sort((a, b) => b.score - a.score);
  const out = [], seen = new Map(), names = new Set();
  const per = brand ? 3 : 2;
  for (const { e } of list) {
    const k = e.brand + e.kind, name = e.name.slice(0, 6);
    if ((seen.get(k) || 0) >= per || names.has(name)) continue;
    seen.set(k, (seen.get(k) || 0) + 1);
    names.add(name);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}
