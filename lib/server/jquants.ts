// =========================================================
// J-Quants・TDnet・Yahoo!ファイナンスから取る（js-app の server.ts と同じ中身）
//   /api/stock/[code]・/api/market・/api/nikkei の Route Handler から呼ぶ
//   API キーは next-app/.env.local の JQUANTS_API_KEY（Next.js が自動で読む。ブラウザには出ない）
// =========================================================
import fs from "node:fs";
import path from "node:path";
import type {
  AppData, Bar, Fins, IndexSeries, MarginRow, MarketApi, NikkeiData, SectorChange, StockApi, TdnetItem,
} from "@/lib/types";
import { cached, daysAgo, num, part, type JqRow } from "./common";

const BASE = process.env.JQUANTS_BASE_URL || "https://api.jquants.com/v2"; // JQUANTS_BASE_URL は動作確認用
export const hasKey = (): boolean => !!process.env.JQUANTS_API_KEY;

// ---------- J-Quants を呼ぶ ----------
function explain(status: number, message: string): string {
  if (status === 401 || status === 403) return `取得できませんでした（キーの確認、または契約プランで使えないデータの可能性。${message}）`;
  if (status === 429) return "回数の上限に達しました。2分ほど待ってから開き直してください";
  return `取得できませんでした（${status} ${message}）`;
}

// pagination_key がなくなるまで続けて取る
async function getAll(apiPath: string, params: Record<string, string>): Promise<JqRow[]> {
  const rows: JqRow[] = [];
  let pagination: string | undefined;
  for (let i = 0; i < 10; i++) {
    const query = new URLSearchParams(params);
    if (pagination) query.set("pagination_key", pagination);
    const res = await fetch(`${BASE}${apiPath}?${query}`, { headers: { "x-api-key": process.env.JQUANTS_API_KEY ?? "" } });
    const body = (await res.json().catch(() => ({}))) as { data?: JqRow[]; pagination_key?: string; message?: string };
    if (!res.ok) throw new Error(explain(res.status, body.message || ""));
    rows.push(...(body.data || []));
    pagination = body.pagination_key;
    if (!pagination) break;
  }
  return rows;
}

// 日足（約1年分）
const getBars = (code: string): Promise<Bar[]> =>
  cached(`bars:${code}`, async () => {
    const rows = await getAll("/equities/bars/daily", { code, from: daysAgo(400), to: daysAgo(0) });
    return rows
      .filter((r) => r.C !== null && r.AdjC !== null)
      .map((r) => ({ date: r.Date, close: r.C, adjClose: r.AdjC, volume: r.Vo || 0 }));
  });

// 決算（EPS・BPS・会社予想）。値はすべて文字なので数値に直す
const getFins = (code: string): Promise<Fins | null> =>
  cached(`fins:${code}`, async () => {
    const rows = await getAll("/fins/summary", { code });
    if (rows.length === 0) return null;
    const sorted = [...rows].sort((a, b) => `${a.DiscDate}${a.DiscTime}`.localeCompare(`${b.DiscDate}${b.DiscTime}`));
    const latestWith = (field: string) => [...sorted].reverse().find((r) => num(r[field]) !== null);
    const eps = latestWith("EPS");
    const bps = latestWith("BPS");
    const fcst = [...sorted].reverse().find((r) => num(r.FEPS) !== null || num(r.NxFEPS) !== null);
    const last = sorted[sorted.length - 1];
    const pl = latestWith("Sales"); // 売上高・営業利益がのっている最新の決算
    const bs = [...sorted].reverse().find((r) => num(r.Eq) !== null && num(r.TA) !== null); // 自己資本・総資産
    const sh = latestWith("ShOutFY"); // 発行済株式数（自己株式をふくむ）
    const fdiv = [...sorted].reverse().find((r) => num(r.FDivAnn) !== null || num(r.NxFDivAnn) !== null); // 年間配当（会社予想）
    const div = latestWith("DivAnn"); // 年間配当（実績）
    const shares = sh ? num(sh.ShOutFY) : null;
    return {
      discDate: last.DiscDate,
      docType: last.DocType,
      eps: eps ? num(eps.EPS) : null,
      feps: fcst ? (num(fcst.FEPS) ?? num(fcst.NxFEPS)) : null,
      bps: bps ? num(bps.BPS) : null,
      sales: pl ? num(pl.Sales) : null,
      op: pl ? num(pl.OP) : null,
      fop: num(last.FOP) ?? num(last.NxFOP),
      equity: bs ? num(bs.Eq) : null,
      assets: bs ? num(bs.TA) : null,
      shares: shares !== null ? shares - (num(sh?.TrShFY) || 0) : null, // 自己株式を引いた株数
      dividend: fdiv ? (num(fdiv.FDivAnn) ?? num(fdiv.NxFDivAnn)) : div ? num(div.DivAnn) : null,
      dividendForecast: !!fdiv, // true なら会社予想、false なら実績
    };
  });

// 信用残（Standard プラン以上）
const getMargin = (code: string): Promise<MarginRow[]> =>
  cached(`margin:${code}`, async () => {
    const rows = await getAll("/markets/margin-interest", { code, from: daysAgo(400), to: daysAgo(0) });
    return rows
      .filter((r) => r.LongVol !== null && r.ShrtVol !== null)
      .map((r) => ({ date: r.Date, long: r.LongVol, short: r.ShrtVol }));
  });

// 適時開示（キー不要の「やのしん TDnet WEB-API」）
const getNews = (code: string): Promise<TdnetItem[]> =>
  cached(`news:${code}`, async () => {
    const res = await fetch(`https://webapi.yanoshin.jp/webapi/tdnet/list/${encodeURIComponent(code)}.json?limit=15`);
    if (!res.ok) throw new Error(`適時開示を取得できませんでした（${res.status}）`);
    const body = (await res.json()) as { items?: { Tdnet: { pubdate: string; title: string; document_url: string } }[] };
    return (body.items || []).map((it) => ({ date: it.Tdnet.pubdate, title: it.Tdnet.title, url: it.Tdnet.document_url }));
  });

// 指数1つの終値（約半年分）
const getIndex = (code: string): Promise<IndexSeries["data"]> =>
  cached(`index:${code}`, async () => {
    const rows = await getAll("/indices/bars/daily", { code, from: daysAgo(200), to: daysAgo(0) });
    return rows.filter((r) => r.C !== null).map((r) => ({ date: r.Date, close: r.C }));
  });

// 33業種の名前は、画面と同じ public/data/app.json（固定データの JSON ファイル）から読む
export function readAppData(): AppData {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", "app.json"), "utf8"));
}

// 33業種の騰落率（業種別指数 0040〜0060 の、直近2営業日の終値から計算）
const getSectors = (lastDate: string, prevDate: string): Promise<SectorChange[]> =>
  cached(`sectors:${lastDate}`, async () => {
    const [today, prev] = await Promise.all([
      getAll("/indices/bars/daily", { date: lastDate }),
      getAll("/indices/bars/daily", { date: prevDate }),
    ]);
    const closeOf = (rows: JqRow[], code: string): number | null => (rows.find((r) => r.Code === code) || {}).C ?? null;
    return readAppData().sectors33.map((name, i) => {
      const code = (0x40 + i).toString(16).toUpperCase().padStart(4, "0");
      const c = closeOf(today, code);
      const p = closeOf(prev, code);
      return { code, name, change: c !== null && p ? ((c - p) / p) * 100 : null };
    });
  });

// TOPIX のほかに自動で取る指数（J-Quants の指数コード表で確認済み）
const AUTO_INDICES = [
  { id: "topix", code: "0000", name: "TOPIX" },
  { id: "prime", code: "0500", name: "東証プライム" },
  { id: "growth250", code: "0070", name: "グロース250" },
  { id: "core30", code: "0028", name: "TOPIX Core30" },
  { id: "standard", code: "0501", name: "東証スタンダード" },
  { id: "reit", code: "0075", name: "東証REIT" },
];

// ---------- /api/stock/[code] の中身 ----------
export async function apiStock(code: string): Promise<StockApi> {
  const news = part(() => getNews(code));
  if (!hasKey()) {
    const none = { ok: false, error: "API キーが未設定です" } as const;
    return { configured: false, bars: none, fins: none, margin: none, news: await news };
  }
  const [bars, fins, margin] = await Promise.all([part(() => getBars(code)), part(() => getFins(code)), part(() => getMargin(code))]);
  return { configured: true, bars, fins, margin, news: await news };
}

// ---------- /api/market の中身 ----------
export async function apiMarket(): Promise<MarketApi> {
  if (!hasKey()) return { configured: false, indices: [], sectors: { ok: false, error: "API キーが未設定です" } };
  const results = await Promise.allSettled(AUTO_INDICES.map((ix) => getIndex(ix.code)));
  const indices: IndexSeries[] = results.flatMap((r, i) =>
    r.status === "fulfilled" && r.value.length >= 2 ? [{ id: AUTO_INDICES[i].id, name: AUTO_INDICES[i].name, data: r.value }] : []
  );
  let sectors: MarketApi["sectors"] = { ok: false, error: "取得できませんでした" };
  const topix = indices.find((ix) => ix.id === "topix");
  if (topix) {
    const last = topix.data[topix.data.length - 1].date;
    const prev = topix.data[topix.data.length - 2].date;
    sectors = await part(async () => ({ date: last, items: await getSectors(last, prev) }));
  }
  return { configured: true, indices, sectors };
}

// ---------- 日経平均（J-Quants にはないので、Yahoo!ファイナンスから取る） ----------
//   Yahoo!ファイナンスのチャート用データ（公開されていない非公式の取得口）。キーはいらない
//   ブラウザから直接は呼べない（CORS）ので、このサーバーが代わりに取って渡す
//   1分間は同じ値を使う（何度も取りに行かない）。仕様が変わると取れなくなることがある
const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/%5EN225";

async function getYahoo(query: string): Promise<JqRow> {
  const res = await fetch(`${YAHOO}?${query}`, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`日経平均を取得できませんでした（${res.status}）`);
  const body = (await res.json()) as { chart?: { result?: JqRow[] } };
  const result = body.chart && body.chart.result ? body.chart.result[0] : null;
  if (!result) throw new Error("日経平均を取得できませんでした（データがありません）");
  return result;
}

export const getNikkei = (): Promise<NikkeiData> =>
  cached(`nikkei:${Math.floor(Date.now() / 60000)}`, async () => {
    // 今日の値（5分足）と、推移の線に使う日足（約3か月）
    const [today, daily] = await Promise.all([getYahoo("range=1d&interval=5m"), getYahoo("range=3mo&interval=1d")]);
    const times: number[] = daily.timestamp || [];
    const closes: (number | null)[] = daily.indicators.quote[0].close || [];
    const history = times
      .map((t, i) => ({ date: new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10), close: closes[i] }))
      .filter((r): r is { date: string; close: number } => r.close != null);
    return {
      price: today.meta.regularMarketPrice,
      prevClose: today.meta.chartPreviousClose, // 前の日の終値
      time: new Date(today.meta.regularMarketTime * 1000).toISOString(),
      history,
    };
  });
