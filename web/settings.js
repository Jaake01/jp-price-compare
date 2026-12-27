// 設定：外觀、匯率與手續費、預算、資料狀態、備份、說明。
import { BRANDS, LABEL, db, isStale, refresh } from './data.js';
import { store, setSettings, exportBackup, importBackup } from './store.js';
import { $, esc, icon, twd, fmtTime, toast, openSheet } from './ui.js';
import { back } from './router.js';
import { howTo } from './home.js';
import { BUILD } from './version.js';

const seg = (name, val, opts, label) => `<div class="seg wide" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button type="button" data-set="${name}" data-val="${v}" aria-pressed="${String(val) === String(v)}">${l}</button>`).join('')}</div>`;

export function applyTheme() {
  const t = store.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
}

export function render(el) {
  const s = store.settings, fx = db.data.FX;
  const fees = [0, 1.5, 1.6, 2];
  if (!fees.includes(s.cardFee)) fees.push(s.cardFee);
  el.innerHTML = `<header class="page-head row"><button type="button" class="icon-btn" data-back aria-label="返回">${icon('back')}</button><h1>設定</h1></header>
    <div class="page settings">
      <section class="card"><h2>匯率</h2>
        <p>參考匯率 ${fx ? `${fx.rate.toFixed(4)}（${esc(fx.date.replace(/-/g, '/'))}）` : '尚無資料'}。換了現金的話，可以填你換到的匯率。</p>
        <label class="field">自訂匯率<input id="setRate" inputmode="decimal" autocomplete="off" placeholder="${fx ? fx.rate.toFixed(4) : '0.2050'}" value="${s.rate || ''}"></label>
        <p class="hint" id="rateMsg">${rateMsg()}</p></section>
      <section class="card"><h2>海外刷卡手續費</h2><p>多數台灣信用卡收 1.5%。付現金就選不計。</p>${seg('cardFee', s.cardFee, fees.map((f) => [f, f ? `${f}%` : '不計']), '海外刷卡手續費')}</section>
      <section class="card"><h2>退稅先扣店家手續費</h2><p>各店手續費不同，例如 UNIQLO 約 1%，細節在「退稅」分頁。</p>${seg('deductFee', s.deductFee, [[true, '先扣'], [false, '不扣']], '退稅先扣店家手續費')}</section>
      <section class="card"><h2>購物預算</h2><label class="field">台幣<input id="setBudget" inputmode="numeric" autocomplete="off" placeholder="不設定" value="${s.budget || ''}"></label><p class="hint" id="budgetMsg">${budgetMsg()}</p></section>
      <section class="card"><h2>外觀</h2>${seg('theme', s.theme, [['auto', '跟系統'], ['light', '淺色'], ['dark', '深色']], '外觀')}</section>
      <section class="card"><h2>商品資料</h2><p>每天早上更新，打開時自動下載有變動的部分。</p>
        <dl class="rows">${BRANDS.map((b) => { const d = db.data[b]; return `<div><dt>${esc(LABEL[b])}<small>${d ? `${d.count.toLocaleString('en-US')} 件` : ''}</small></dt><dd class="${d && isStale(d.updatedAt) ? 'stale' : ''}">${d ? fmtTime(d.updatedAt) : '尚無資料'}</dd></div>`; }).join('')}</dl>
        <button type="button" class="btn" data-refresh${db.loading ? ' disabled' : ''}>${icon('refresh', 18)}${db.loading ? '更新中…' : '現在更新'}</button></section>
      <section class="card"><h2>備份</h2><p>清單、收藏和設定只存在這支手機。換手機前先匯出，再到新手機匯入。</p>
        <div class="btn-row"><button type="button" class="btn" data-export>${icon('down', 18)}匯出備份</button><button type="button" class="btn" data-import>匯入備份</button><input type="file" id="importFile" accept="application/json,.json" hidden></div></section>
      <section class="card"><h2>怎麼查</h2>${howTo}<button type="button" class="btn" data-install>加到主畫面的方法</button></section>
      <p class="foot">日牌比價不是官方網站，與各品牌、退稅公司沒有合作關係。商品名稱、圖片與商標屬於各品牌。價格僅供參考，以店內標示和收據為準。<br>版本 ${esc(BUILD === '__' + 'BUILD__' ? '開發中' : BUILD)}・掃描元件 ZXing（Apache 2.0）、zxing-wasm（MIT）・字型 Barlow（OFL）</p>
    </div>`;
}

const rateMsg = () => (store.settings.rate ? `目前用自訂匯率：¥1,000 = ${twd(store.settings.rate * 1000)}` : '目前用參考匯率。');
const budgetMsg = () => (store.settings.budget ? `清單會顯示離 ${twd(store.settings.budget)} 還剩多少。` : '設定後，購物清單會顯示還剩多少。');

let prompt = null; // Android 的安裝提示
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
export async function install() {
  if (prompt) { const p = prompt; prompt = null; await p.prompt(); return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  openSheet('加到主畫面', ios
    ? '<ol class="steps"><li>用 Safari 打開這個網頁</li><li>點工具列的「分享」按鈕</li><li>往下滑，選「加入主畫面」</li><li>點右上角「加入」</li></ol>'
    : '<ol class="steps"><li>用 Chrome 打開這個網頁</li><li>點右上角「⋮」</li><li>選「加到主畫面」或「安裝應用程式」</li></ol>');
}

export function click(e, rerender) {
  const hit = (s) => e.target.closest(s);
  let b;
  if (hit('[data-back]')) back('#/');
  else if ((b = hit('[data-set]'))) {
    const v = b.dataset.val;
    setSettings({ [b.dataset.set]: b.dataset.set === 'cardFee' ? Number(v) : b.dataset.set === 'deductFee' ? v === 'true' : v });
    applyTheme();
    rerender(`[data-set="${b.dataset.set}"][data-val="${v}"]`);
  } else if (hit('[data-export]')) doExport();
  else if (hit('[data-import]')) $('#importFile').click();
}

export function input(e) {
  if (e.target.id === 'setRate') {
    const raw = e.target.value.normalize('NFKC').trim(), v = Number(raw);
    const ok = !raw || (v >= 0.05 && v <= 1);
    if (ok) setSettings({ rate: raw ? v : null });
    $('#rateMsg').textContent = ok ? rateMsg() : '請填 1 日圓等於多少台幣，例如 0.205。';
  } else if (e.target.id === 'setBudget') {
    setSettings({ budget: Number(e.target.value.normalize('NFKC').replace(/[^\d]/g, '')) || 0 });
    $('#budgetMsg').textContent = budgetMsg();
  }
}

async function doExport() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const name = `日牌比價備份-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
  const file = new File([exportBackup()], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function change(e, rerender) {
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  try {
    importBackup(await e.target.files[0].text());
    applyTheme();
    rerender();
    document.dispatchEvent(new CustomEvent('bagchange'));
    toast('已還原清單、收藏和設定');
  } catch (err) { toast(err.message || '讀不到這個檔案'); }
}
