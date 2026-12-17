// =========================================================
// 代表指数のカードに並べる中身を作る（js-app の main.ts の autoIndexRecords・indexCards）
//   自動で取れた指数（J-Quants・Yahoo!ファイナンス・信用情報DB）と、手入力の記録を1つの並びにする
// =========================================================
import type { AppData, DbDerivativesApi, IndexDef, IndexRecord, MarketApi, NikkeiData } from "@/lib/types";
import { formatNum } from "@/lib/format";

// API から取れた指数を、手入力と同じ形（IndexRecord）に直す
export function autoIndexRecords(market: MarketApi | null, nikkei: NikkeiData | null, der: DbDerivativesApi | null): Record<string, IndexRecord> {
  const out: Record<string, IndexRecord> = {};
  for (const ix of market?.indices || []) {
    const last = ix.data[ix.data.length - 1];
    const prev = ix.data[ix.data.length - 2];
    out[ix.id] = {
      name: ix.name,
      value: last.close,
      change: Number((last.close - prev.close).toFixed(2)),
      updatedAt: new Date(`${last.date}T15:30:00+09:00`).toISOString(),
      auto: true,
      source: "J-Quants",
      history: ix.data.slice(-60).map((t) => ({ at: t.date, value: t.close })),
    };
  }
  // 7. 先物・オプション（信用情報データベース）
  if (der) {
    for (const f of der.futures) {
      if (f.close == null) continue;
      out[f.name === "日経225先物" ? "nk225f" : "nkvif"] = {
        name: `${f.name}（${f.contract.slice(2).replace("-", "/")}限）`,
        value: f.close,
        change: f.prevClose != null ? Number((f.close - f.prevClose).toFixed(2)) : null,
        updatedAt: new Date(`${f.date}T15:45:00+09:00`).toISOString(),
        auto: true,
        source: "信用情報DB",
        foot: `${f.date.slice(5).replace("-", "/")}・SQ ${f.sqDate.slice(5).replace("-", "/")}${f.openInterest != null ? `・建玉 ${formatNum(f.openInterest)}枚` : ""}`,
        history: f.history.map((h) => ({ at: h.date, value: h.close })),
      };
    }
    if (der.option && der.option.baseVol != null) {
      out.nk225op = {
        name: `225オプション 基準ボラ（${der.option.contract.slice(2).replace("-", "/")}限）`,
        value: der.option.baseVol,
        change: null,
        updatedAt: new Date(`${der.option.date}T15:45:00+09:00`).toISOString(),
        auto: true,
        source: "信用情報DB",
        foot: `${der.option.date.slice(5).replace("-", "/")}・SQ ${der.option.sqDate.slice(5).replace("-", "/")}・％`,
        history: [],
      };
    }
  }
  // 日経平均は J-Quants にないので、Yahoo!ファイナンスから取った値を使う
  if (nikkei) {
    out.nk225 = {
      name: "日経平均",
      value: nikkei.price,
      change: Number((nikkei.price - nikkei.prevClose).toFixed(2)),
      updatedAt: nikkei.time,
      auto: true,
      source: "Yahoo!ファイナンス",
      realtime: true,
      history: nikkei.history.slice(-60).map((t) => ({ at: t.date, value: t.close })),
    };
  }
  return out;
}

// 並べる順番：日経平均（自動で取れればその値、なければ手入力）→ 自動で取れた指数 → 残りの手入力
export function indexCards(app: AppData, auto: Record<string, IndexRecord>, manual: Record<string, IndexRecord>): { def: IndexDef; d: IndexRecord | undefined }[] {
  if (app.indices.length === 0) return [];
  const first = app.indices[0];
  const cards = [{ def: first, d: auto[first.id] || manual[first.id] }];
  for (const id in auto) {
    if (id === first.id) continue; // 日経平均は先頭に出したので飛ばす
    const def = app.indices.find((x) => x.id === id) || { id, name: auto[id].name ?? id, unit: "pt", digits: 2, links: [] };
    cards.push({ def, d: auto[id] });
  }
  for (const def of app.indices.slice(1)) {
    if (!auto[def.id]) cards.push({ def, d: manual[def.id] });
  }
  return cards;
}

// 記録した値の推移を、小さな線グラフ（SVG の polyline）の点の並びにする
export function sparkPoints(history: IndexRecord["history"] | undefined, w = 160, h = 40): { points: string; up: boolean } | null {
  if (!history || history.length < 2) return null;
  const values = history.slice(-30).map((x) => x.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  let points = "";
  for (let i = 0; i < values.length; i++) {
    const x = (i / (values.length - 1)) * w;
    const y = max === min ? h / 2 : h - ((values[i] - min) / (max - min)) * (h - 4) - 2;
    points += `${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return { points: points.trim(), up: values[values.length - 1] >= values[0] };
}
