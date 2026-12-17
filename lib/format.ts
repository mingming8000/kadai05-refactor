// =========================================================
// 小さな道具（数字の形・指標の計算）。js-app の main.ts・db.ts・live.ts の関数と同じ
//   React は {文字} を自動で無害にして出すので、js-app の escapeHtml はいらない
// =========================================================
import type { Bar, Stock } from "@/lib/types";

// 日時を「2026/12/07 14:05」の形にする
export function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 数字を 3,501 のようにカンマ区切りにする（空なら「—」）
export function formatNum(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  return n.toLocaleString("ja-JP", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// 0 より大きい数か（null・undefined なら false）
export function isPositive(n: number | null | undefined): n is number {
  return n != null && n > 0;
}

// 指標の計算（割れない・意味がないときは null）
export function calcPer(s: Stock): number | null { return isPositive(s.price) && isPositive(s.eps) ? s.price / s.eps : null; }
export function calcPbr(s: Stock): number | null { return isPositive(s.price) && isPositive(s.bps) ? s.price / s.bps : null; }
export function calcMarginRatio(s: Stock): number | null { return isPositive(s.marginBuy) && isPositive(s.marginSell) ? s.marginBuy / s.marginSell : null; }
// 企業価値・収益力の指標（金額は「億円」、割合は「%」で返す）
export function calcMarketCap(s: Stock): number | null { return isPositive(s.price) && isPositive(s.shares) ? (s.price * s.shares) / 1e8 : null; }
export function calcYield(s: Stock): number | null { return isPositive(s.price) && s.dividend != null && s.dividend >= 0 ? (s.dividend / s.price) * 100 : null; }
export function calcPayout(s: Stock): number | null { return isPositive(s.eps) && s.dividend != null ? (s.dividend / s.eps) * 100 : null; }
export function calcRoe(s: Stock): number | null { return s.eps != null && isPositive(s.bps) ? (s.eps / s.bps) * 100 : null; }
export function calcOpMargin(s: Stock): number | null { return s.op != null && isPositive(s.sales) ? (s.op / s.sales) * 100 : null; }
export function calcEquityRatio(s: Stock): number | null { return s.equity != null && isPositive(s.assets) ? (s.equity / s.assets) * 100 : null; }

// 億円の金額を「1,234億円」「4.56兆円」の形にする
export function formatOku(oku: number | null | undefined): string {
  if (oku === null || oku === undefined || !isFinite(oku)) return "—";
  return Math.abs(oku) >= 10000 ? `${formatNum(oku / 10000, 2)}兆円` : `${formatNum(oku)}億円`;
}

// 数字の入力欄の値を数値に（空なら null）
export function numOrNull(value: string): number | null {
  return value === "" ? null : Number(value);
}

export const okuYen = (yen: number): number => yen / 1e8; // 円 → 億円
// 金額を「12.3億円」か、1億円より小さければ「4,560万円」の形にする
export function formatYen(yen: number, plus = false): string {
  const sign = plus && yen > 0 ? "+" : "";
  return Math.abs(yen) >= 1e8 ? `${sign}${formatNum(yen / 1e8, 1)}億円` : `${sign}${formatNum(yen / 1e4)}万円`;
}
export const signed = (n: number | null, digits = 0): string => (n == null ? "—" : `${n > 0 ? "+" : ""}${formatNum(n, digits)}`);

// 上げ＝up（赤）、下げ＝down（青）のクラス名
export const upDown = (n: number | null | undefined): string => (n == null ? "" : n > 0 ? "up" : n < 0 ? "down" : "");

// 前日比（日足の最後の2本から）
export function dayChange(bars: Bar[]): { diff: number; pct: number } | null {
  if (bars.length < 2) return null;
  const a = bars[bars.length - 2];
  const b = bars[bars.length - 1];
  return { diff: b.close - a.close, pct: ((b.adjClose - a.adjClose) / a.adjClose) * 100 };
}

// n 日の移動平均（足りないところは null）
export function movingAverage(values: number[], n: number): (number | null)[] {
  return values.map((_, i) => {
    if (i + 1 < n) return null;
    let sum = 0;
    for (let j = i + 1 - n; j <= i; j++) sum += values[j];
    return sum / n;
  });
}

// 検索しやすい形にそろえる：全角→半角、ひらがな→カタカナ、小文字
export function normalize(text: string): string {
  return String(text)
    .normalize("NFKC")
    .replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .toLowerCase();
}

// 騰落率から色を決める（上げ＝赤、下げ＝青。大きいほど濃い）
export function tileColor(change: number): string {
  const strength = Math.min(Math.abs(change) / 3, 1); // ±3% で一番濃い
  const alpha = 0.15 + strength * 0.75;
  const rgb = change >= 0 ? "255, 77, 94" : "61, 139, 255";
  return `rgba(${rgb}, ${alpha.toFixed(2)})`;
}

// Chart.js の軸の色（暗い背景に合わせる）
export const AXIS = { ticks: { color: "#8a93a6", maxTicksLimit: 6 }, grid: { color: "rgba(255,255,255,0.06)" } };
