// =========================================================
// API の値（/api/stock/[code] の答え）を、銘柄と同じ形に直す道具（js-app の ts/live.ts の前半と同じ）
//   取れた値は自分の入力（kabuDash_stocks）には書き込まず、表示するときだけ上から重ねる
// =========================================================
import type { Bar, Part, Stock, StockApi } from "@/lib/types";

// 取れていればその中身を、取れていなければ空の配列を返す
export function partData<T>(part: Part<T[]> | undefined): T[] {
  return part && part.ok ? part.data : [];
}

// 自動取得の株価（日足）。取れていなければ空の配列
export function liveBars(data: StockApi | null): Bar[] {
  return data ? partData(data.bars) : [];
}

// API の値を、銘柄と同じ形（Stock の項目）に直す。値のある項目だけを返す
export function liveValues(data: StockApi | null): Partial<Stock> {
  const out: Partial<Stock> = {};
  if (!data) return out;
  const bars = partData(data.bars);
  const fins = data.fins.ok ? data.fins.data : null;
  const margin = partData(data.margin);
  const last = bars[bars.length - 1];
  const lastMargin = margin[margin.length - 1];
  const oku = (v: number | null): number | null => (v != null ? v / 1e8 : null); // 金額は「億円」にそろえる
  // 値があるものだけ out に入れる（null の項目は入れないので、手入力の値が残る）
  const put = (field: keyof Stock, value: number | null | undefined) => {
    if (value != null) (out as Record<string, unknown>)[field] = value;
  };
  if (last) {
    put("price", last.close);
    out.updatedAt = new Date(`${last.date}T15:30:00+09:00`).toISOString();
  }
  if (fins) {
    put("eps", fins.feps ?? fins.eps); // PER は会社予想の EPS を使う（なければ実績）
    put("bps", fins.bps);
    put("shares", fins.shares);
    put("dividend", fins.dividend);
    put("sales", oku(fins.sales));
    put("op", oku(fins.op));
    put("equity", oku(fins.equity));
    put("assets", oku(fins.assets));
    if (fins.dividend != null) out.dividendForecast = fins.dividendForecast;
  }
  if (lastMargin) {
    put("marginBuy", lastMargin.long);
    put("marginSell", lastMargin.short);
  }
  return out;
}

// その項目の値はどこから来たか（自動＝API／サンプル／手入力）
export function sourceOf(s: Stock, data: StockApi | null, field: keyof Stock): "auto" | "sample" | "manual" | "" {
  if (liveValues(data)[field] != null) return "auto";
  if (s[field] == null) return "";
  return s.sample ? "sample" : "manual";
}
