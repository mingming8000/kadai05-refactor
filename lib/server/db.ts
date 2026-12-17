// =========================================================
// 信用情報データベース（自分のパソコンの SQLite ファイルを読むだけ。js-app の server.ts と同じ中身）
//   別の作業で毎日更新している margin_daily.db・jquants_daily.db を、Node.js に入っている SQLite で読む
//   場所は .env.local の KABU_DB_DIR。書き込みはしない（readOnly）。同じ答えは10分間覚えておく
//   /api/db/… の Route Handler から呼ぶ
// =========================================================
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite"; // Node.js に入っている SQLite（型は types/node-sqlite.d.ts）
import type {
  DbAlertsApi, DbCalendarItem, DbDerivativesApi, DbMarketApi, DbSectorShortApi, DbStockApi, FutureInfo,
  MarginAlert, MarginTradeDay, SectorShort, ShortReport, StockEvents, ValuationDay,
} from "@/lib/types";
import { cached, daysAgo } from "./common";

function openDb(name: string): DatabaseSync {
  const dir = process.env.KABU_DB_DIR || "";
  if (!dir) throw new Error("信用情報データベースの場所（.env.local の KABU_DB_DIR）が未設定です");
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) throw new Error(`${name} が見つかりません（KABU_DB_DIR を確認してください）`);
  return new DatabaseSync(file, { readOnly: true, timeout: 5000 });
}

// DB を開いて、使い終わったら閉じる
function withDb<T>(name: string, task: (db: DatabaseSync) => T): T {
  const db = openDb(name);
  try {
    return task(db);
  } finally {
    db.close();
  }
}

const dbCode = (code: string): string => (code.length === 4 ? `${code}0` : code); // DB の銘柄コードは5けた（7203 → 72030）
const toNum = (v: unknown): number | null => (v === null || v === undefined || v === "" || v === "*" ? null : Number(v));

// 公表の理由（DB の列 → 画面に出す言葉）
const ALERT_REASONS: [string, string][] = [
  ["PubReason_DailyPublication", "日々公表"],
  ["PubReason_Restricted", "信用取引の規制"],
  ["PubReason_Monitoring", "監視"],
  ["PubReason_RestrictedByJSF", "日証金の制限措置"],
  ["PubReason_PrecautionByJSF", "日証金の注意喚起"],
  ["PubReason_UnclearOrSecOnAlert", "その他（注意喚起中など）"],
];

// 1. いちばん新しい申込日の、日々公表銘柄・規制の対象の一覧
export const getDbAlerts = (): Promise<DbAlertsApi> =>
  cached("db:alerts", async () =>
    withDb("margin_daily.db", (db) => {
      const last = db.prepare("select max(AppDate) as d from alert").get();
      const appDate: string = last ? last.d : "";
      const rows = db.prepare("select * from alert where AppDate = ?").all(appDate);
      const items: MarginAlert[] = rows.map((r) => ({
        code: String(r.Code).length === 5 && String(r.Code).endsWith("0") ? String(r.Code).slice(0, 4) : String(r.Code),
        appDate: r.AppDate,
        pubDate: r.PubDate,
        longOut: r.LongOut,
        longChg: toNum(r.LongOutChg),
        shortOut: r.ShrtOut,
        shortChg: toNum(r.ShrtOutChg),
        reasons: ALERT_REASONS.filter(([col]) => r[col] === "1").map(([, label]) => label),
      }));
      return { appDate, items };
    })
  );

// 2. 銘柄ごとの、信用の売買内訳（直近60営業日）
export const getDbStock = (code: string): Promise<DbStockApi> =>
  cached(`db:stock:${code}`, async () =>
    withDb("margin_daily.db", (db) => {
      const rows = db
        .prepare("select Date, MrgnBuyNewVa, MrgnSellCloseVa, MrgnSellNewVa, MrgnBuyCloseVa from breakdown where Code = ? order by Date desc limit 60")
        .all(dbCode(code));
      const trades: MarginTradeDay[] = rows.reverse().map((r) => ({
        date: r.Date,
        newBuy: r.MrgnBuyNewVa || 0,
        closeSell: r.MrgnSellCloseVa || 0,
        newSell: r.MrgnSellNewVa || 0,
        closeBuy: r.MrgnBuyCloseVa || 0,
      }));
      return { trades, ...withDb("jquants_daily.db", (jq) => stockExtras(jq, code)) };
    })
  );

// 4〜6. 銘柄ごとの空売り残高の報告・決算と配当の予定・指標の推移（jquants_daily.db）
function stockExtras(db: DatabaseSync, code: string): Pick<DbStockApi, "shorts" | "events" | "valuation"> {
  const c = dbCode(code);
  // 空売り残高の報告：直近180日の報告から、機関（＋ファンド）ごとに最新の1件
  const since = daysAgo(180);
  const reportRows = db
    .prepare("select * from short_sale_report where Code = ? and DiscDate >= ? order by DiscDate desc, CalcDate desc")
    .all(c, since);
  const seen = new Set<string>();
  const shorts: ShortReport[] = [];
  for (const r of reportRows) {
    const key = `${r.SSName}|${r.FundName || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    shorts.push({
      name: r.SSName,
      fund: r.FundName || "",
      ratio: (toNum(r.ShrtPosToSO) ?? 0) * 100,
      prevRatio: toNum(r.PrevRptRatio) != null ? (toNum(r.PrevRptRatio) as number) * 100 : null,
      calcDate: r.CalcDate,
      discDate: r.DiscDate,
    });
  }
  shorts.sort((a, b) => b.ratio - a.ratio);
  return { shorts: shorts.slice(0, 10), events: stockEvents(db, c), valuation: stockValuation(db, c) };
}

// 決算発表予定（今日以降でいちばん近い日）と、基準日が今日以降の配当
const DIV_STATUS: Record<string, string> = { "1": "決定", "2": "予想", "3": "取消" };
const DIV_TERM: Record<string, string> = { "1": "中間", "2": "期末", "3": "その他" };
function stockEvents(db: DatabaseSync, c: string): StockEvents {
  const today = daysAgo(0);
  const e = db
    .prepare("select SchDate, FQName from fins_earnings_date where Code = ? and SchDate >= ? order by SchDate, PubDate desc limit 1")
    .get(c, today);
  // 同じ基準日の配当は、いちばん新しい公表を使う
  const divRows = db
    .prepare("select * from fins_dividend where Code = ? and RecDate >= ? order by RecDate, PubDate desc, PubTime desc")
    .all(c, today);
  const dividends: StockEvents["dividends"] = [];
  const seen = new Set<string>();
  for (const r of divRows) {
    if (seen.has(r.RecDate)) continue;
    seen.add(r.RecDate);
    if (r.StatCode === "3") continue; // 取消は出さない
    dividends.push({ recDate: r.RecDate, exDate: r.ExDate, rate: r.DivRate, status: DIV_STATUS[r.StatCode] || "", term: DIV_TERM[r.IFCode] || "" });
  }
  return { earnings: e ? { date: e.SchDate, fq: e.FQName } : null, dividends };
}

// 指標の推移（約3年分の毎日。表示が重くならないよう、週に1日に間引く）
function stockValuation(db: DatabaseSync, c: string): ValuationDay[] {
  const rows = db.prepare("select Date, PER, FwdPER, PBR, ROE, MktCap from valuation where Code = ? order by Date").all(c);
  const out: ValuationDay[] = rows.map((r) => ({
    date: r.Date,
    per: toNum(r.PER),
    fwdPer: toNum(r.FwdPER),
    pbr: toNum(r.PBR),
    roe: toNum(r.ROE) != null ? (toNum(r.ROE) as number) * 100 : null,
    mktCap: toNum(r.MktCap) != null ? (toNum(r.MktCap) as number) / 100 : null, // 百万円 → 億円
  }));
  return out.filter((_, i) => i % 5 === 0 || i === out.length - 1);
}

// 4. 業種別の空売り比率（いちばん新しい日と、その前の日）
export const getDbSectorShort = (): Promise<DbSectorShortApi> =>
  cached("db:sectorShort", async () =>
    withDb("jquants_daily.db", (db) => {
      const dates = db.prepare("select distinct Date from short_ratio order by Date desc limit 2").all();
      const [date, prevDate] = [dates[0] ? dates[0].Date : "", dates[1] ? dates[1].Date : ""];
      const names: Record<string, string> = {};
      // 業種名の半角の「･」「､」を全角にそろえる（33業種の騰落のタイルと名前を合わせるため）
      for (const r of db.prepare("select distinct S33, S33Nm from master where S33 != '9999'").all()) names[r.S33] = String(r.S33Nm).normalize("NFKC");
      const ratioOf = (d: string): Record<string, number> => {
        const out: Record<string, number> = {};
        for (const r of db.prepare("select * from short_ratio where Date = ?").all(d)) {
          const sell = Number(r.SellExShortVa) || 0;
          const short = (Number(r.ShrtWithResVa) || 0) + (Number(r.ShrtNoResVa) || 0);
          if (sell + short > 0) out[r.S33] = (short / (sell + short)) * 100; // 空売り比率＝空売り ÷（実需の売り＋空売り）
        }
        return out;
      };
      const now = ratioOf(date);
      const prev = prevDate ? ratioOf(prevDate) : {};
      const items: SectorShort[] = Object.keys(now)
        .filter((s) => names[s])
        .map((s) => ({ name: names[s], ratio: now[s], prevRatio: prev[s] ?? null }));
      return { date, prevDate, items };
    })
  );

// 7. 先物・オプション：日経225先物と日経VI先物の中心限月、日経225オプションの基準ボラティリティ
export const getDbDerivatives = (): Promise<DbDerivativesApi> =>
  cached("db:derivatives", async () =>
    withDb("jquants_daily.db", (db) => {
      const futureOf = (prodCat: string, name: string): FutureInfo | null => {
        // いちばん新しい日の中心限月（CCMFlag = 1）
        const r = db
          .prepare("select * from futures_daily where ProdCat = ? and CCMFlag = '1' order by Date desc limit 1")
          .get(prodCat);
        if (!r) return null;
        const hist = db
          .prepare("select Date, C, Settle from futures_daily where Code = ? order by Date desc limit 61")
          .all(r.Code)
          .reverse()
          .map((h) => ({ date: h.Date as string, close: toNum(h.C) || toNum(h.Settle) }))
          .filter((h): h is { date: string; close: number } => h.close != null && h.close > 0);
        const last = hist[hist.length - 1];
        const prev = hist[hist.length - 2];
        return {
          name,
          contract: r.CM,
          sqDate: r.SQD,
          date: r.Date,
          close: last ? last.close : null,
          prevClose: prev ? prev.close : null,
          openInterest: toNum(r.OI),
          volume: toNum(r.Vo),
          history: hist.slice(-60),
        };
      };
      const futures = [futureOf("NK225F", "日経225先物"), futureOf("NKVIF", "日経VI先物")].filter((f): f is FutureInfo => f != null);
      const o = db
        .prepare("select Date, CM, SQD, BaseVol from options225_daily where Date = (select max(Date) from options225_daily) and BaseVol is not null and BaseVol != '' order by CM limit 1")
        .get();
      const option = o ? { contract: o.CM, sqDate: o.SQD, baseVol: toNum(o.BaseVol), date: o.Date } : null;
      return { futures, option };
    })
  );

// 5. ウォッチリストの銘柄の、次の決算発表と配当（まとめて）
export const getDbCalendar = (codes: string[]): Promise<DbCalendarItem[]> =>
  cached(`db:calendar:${codes.join(",")}`, async () =>
    withDb("jquants_daily.db", (db) =>
      codes.map((code) => {
        const ev = stockEvents(db, dbCode(code));
        return { code, earnings: ev.earnings, dividend: ev.dividends[0] || null };
      })
    )
  );

// 3. 市場全体の需給：全銘柄の信用残の合計（直近60日）と、投資部門別の売買差額（直近12週・東証と名証の合計）
export const getDbMarket = (): Promise<DbMarketApi> =>
  cached("db:market", async () => {
    const margin = withDb("margin_daily.db", (db) =>
      db
        // 金額（LongVal）が入っているのは 2026-09-25 以降の毎日の分だけなので、金額のある日だけ使う
        .prepare("select Date, sum(LongVal) as longVal, sum(ShrtVal) as shortVal, count(*) as count from weekly where LongVal is not null group by Date order by Date desc limit 60")
        .all()
        .reverse()
        .map((r) => ({ date: r.Date, longVal: r.longVal, shortVal: r.shortVal, count: r.count }))
    );
    const oku = (v: unknown): number => Math.round((Number(v) || 0) / 1e5); // 千円 → 億円
    const investors = withDb("jquants_daily.db", (db) =>
      db
        .prepare("select * from investor_types where Section = 'TokyoNagoya' order by EnDate desc limit 12")
        .all()
        .reverse()
        .map((r) => ({
          stDate: r.StDate,
          enDate: r.EnDate,
          pubDate: r.PubDate,
          foreign: oku(r.FrgnBal),
          individual: oku(r.IndBal),
          trustBank: oku(r.TrstBnkBal),
          invTrust: oku(r.InvTrBal),
          prop: oku(r.PropBal),
        }))
    );
    return { margin, investors };
  });
