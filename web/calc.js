// 價格計算（SPEC「價格計算」「退稅規則」）。純函式，方便測試。

export const REFUND_MIN_EX_TAX = 5000; // 同店同日未稅滿 ¥5,000

// feePct：退稅公司或店家手續費，占未稅金額的 %（退回的稅金會先扣掉）；feeFixed：每筆固定扣的日圓
// cardPct：海外刷卡手續費 %（以刷卡金額計，退稅不會退這筆）
export function calc(jpyInclTax, taxRatePct, rate, twPrice, { feePct = 0, feeFixed = 0, cardPct = 0 } = {}) {
  const exTax = Math.round(jpyInclTax / (1 + taxRatePct / 100));
  const tax = jpyInclTax - exTax;
  const back = Math.max(0, tax - (exTax * feePct) / 100 - feeFixed); // 實際拿回的日圓
  const card = (jpyInclTax * rate * cardPct) / 100;
  const pay = jpyInclTax * rate + card; // 換算台幣（刷卡當下）
  const refund = pay - back * rate;     // 退稅後台幣
  const diff = twPrice - refund;        // 正數 = 日本比較便宜
  const share = (d) => (twPrice ? Math.round((Math.abs(d) / twPrice) * 100) : 0);
  return {
    exTax,
    pay: Math.round(pay),
    card: Math.round(card),
    back: Math.round(back * rate),
    refund: Math.round(refund),
    diff: Math.round(diff),
    pct: share(diff),
    cheaper: diff >= 0,
    diffNoRefund: Math.round(twPrice - pay),
    pctNoRefund: share(twPrice - pay),
    meetsThreshold: exTax >= REFUND_MIN_EX_TAX,
    thresholdInclTax: taxRatePct === 10 ? 5500 : 5400,
  };
}

// 日本吊牌價在多少日圓以下才比台灣便宜（無條件捨去到十位）
export function breakEven(twPrice, taxRatePct, rate, opts = {}, withRefund = true) {
  if (!twPrice || !rate) return 0;
  const per = calc(1e6, taxRatePct, rate, 0, { ...opts, feeFixed: 0 });
  return Math.floor(twPrice / ((withRefund ? per.refund : per.pay) / 1e6) / 10) * 10;
}

export function fmtTwd(n) {
  return 'NT$' + Math.round(n).toLocaleString('en-US');
}

export function parseJpy(str) {
  const s = String(str).normalize('NFKC').replace(/[^\d]/g, '');
  return s ? parseInt(s, 10) : 0;
}
