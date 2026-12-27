// 掃描條碼。Android Chrome 用瀏覽器內建的 BarcodeDetector；iPhone 等沒有內建的，改用隨 App 附上的 ZXing（vendor/zxing）。
const WANTED = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
const ZXING_FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'ITF'];
const INTERVAL_MS = 120;
const base = new URL('vendor/zxing/', import.meta.url);

export function scanSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && ('BarcodeDetector' in window || 'WebAssembly' in window);
}

async function nativeFormats() {
  if (!('BarcodeDetector' in window)) return [];
  try { const s = await window.BarcodeDetector.getSupportedFormats(); return WANTED.filter((f) => s.includes(f)); } catch (e) { return []; }
}

let zxing = null;
function loadZxing() {
  if (!zxing) {
    zxing = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('reader.js', base).href;
      s.onload = () => resolve(window.ZXingWASM);
      s.onerror = () => { zxing = null; s.remove(); reject(new Error('zxing')); };
      document.head.append(s);
    }).then(async (z) => {
      await z.prepareZXingModule({ overrides: { locateFile: (p, prefix) => (p.endsWith('.wasm') ? new URL('zxing_reader.wasm', base).href : prefix + p) }, fireImmediately: true });
      return z;
    }).catch((e) => { zxing = null; throw e; });
  }
  return zxing;
}

// 沒有內建掃描的手機：開機閒置時先把掃描元件存起來，之後離線也能掃
export async function warmScanner() {
  if (!scanSupported() || (await nativeFormats()).includes('ean_13')) return;
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  for (const f of ['reader.js', 'zxing_reader.wasm']) fetch(new URL(f, base)).catch(() => {});
}

// 回傳「看一眼影像 → 條碼或 null」的函式
async function makeReader(video) {
  const formats = await nativeFormats();
  if (formats.includes('ean_13')) {
    const d = new window.BarcodeDetector({ formats });
    return async () => { const r = await d.detect(video); return r.length ? r[0].rawValue : null; };
  }
  const z = await loadZxing();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async () => {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return null;
    // 只看畫面中間那一段（和框線大致相同），比較快也比較準
    const w = Math.round(vw * 0.92), h = Math.round(Math.min(vh * 0.5, w * 0.6));
    const k = Math.min(1, 1000 / w);
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
    const r = await z.readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ZXING_FORMATS, tryHarder: true, maxNumberOfSymbols: 1 });
    return r.length ? r[0].text : null;
  };
}

/**
 * 開相機掃描，連續兩次讀到同一個號碼才算數（避免誤讀）。
 * 回傳 { promise, stop, torch }；promise 解析為條碼字串，取消時為 null。
 */
export function startScan(video, onReady = () => {}) {
  let stopped = false, stream = null, timer = null, finish;
  const promise = new Promise((resolve, reject) => {
    finish = (val, err) => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      if (err) reject(err); else resolve(val);
    };
  });
  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream;
      await video.play();
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      onReady({ torch: caps.torch === true });
      const read = await makeReader(video);
      let last = null;
      const tick = async () => {
        if (stopped) return;
        try {
          const code = String((await read()) || '').trim() || null;
          if (code && code === last) return finish(code);
          if (code) last = code;
        } catch (e) { /* 這一格辨識失敗就換下一格 */ }
        timer = setTimeout(tick, INTERVAL_MS);
      };
      tick();
    } catch (e) { finish(null, e); }
  })();
  const torch = (on) => stream && stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }).catch(() => {});
  return { promise, stop: () => finish(null), torch };
}
