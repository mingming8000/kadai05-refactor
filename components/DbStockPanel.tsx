"use client";
// 銘柄の詳細の下半分：信用情報DB の表示（js-app の ts/db.ts の dbStockHtml・shortReportHtml・eventsHtml・valuationHtml）
//   1. 日々公表銘柄の印  2. 信用の売買内訳（毎日）  4. 空売り残高の報告  5. 決算・配当の予定  6. 指標の推移
import type { ChartConfiguration } from "chart.js";
import type { DbStockApi, MarginAlert, Saved, StockEvents } from "@/lib/types";
import { AXIS, formatDate, formatNum, formatOku, formatYen, okuYen, signed, upDown } from "@/lib/format";
import ChartCanvas from "./ChartCanvas";

// 決算発表予定と配当の行（カレンダーのカードでも使う）
export function EventLines({ earnings, dividends }: { earnings: StockEvents["earnings"]; dividends: StockEvents["dividends"] }) {
  return (
    <>
      {earnings
        ? <li><span className="muted">決算発表予定</span><b>{earnings.date}</b><small>{earnings.fq}</small></li>
        : <li><span className="muted">決算発表予定</span><span className="muted">まだ公表されていません</span></li>}
      {dividends.map((d) => (
        <li key={d.recDate}><span className="muted">配当（{d.term}）</span><b>基準日 {d.recDate}</b><small>権利落ち日 {d.exDate}・1株 {d.rate}円（{d.status}）</small></li>
      ))}
    </>
  );
}

// 今の値が、期間の中で低いほうから何％の位置か（0％＝いちばん低い、100％＝いちばん高い）
function rankInRange(values: number[], now: number): number {
  let below = 0;
  for (const v of values) if (v < now) below++;
  return values.length > 1 ? Math.round((below / (values.length - 1)) * 100) : 0;
}

function Valuation({ data }: { data: DbStockApi }) {
  const rows = data.valuation || [];
  if (rows.length < 2) return null;
  const last = rows[rows.length - 1];
  const line = (label: string, key: "per" | "pbr" | "roe" | "mktCap", unit: string, digits: number) => {
    const values = rows.map((r) => r[key]).filter((v): v is number => v != null && (key === "roe" || v > 0));
    const now = last[key];
    if (now == null || values.length < 2) return <li key={key}><span className="muted">{label}</span><span className="muted">—</span></li>;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const value = key === "mktCap" ? formatOku(now) : `${formatNum(now, digits)}${unit}`;
    const range = key === "mktCap" ? `${formatOku(min)}〜${formatOku(max)}` : `${formatNum(min, digits)}〜${formatNum(max, digits)}${unit}`;
    return <li key={key}><span className="muted">{label}</span><b>{value}</b><small>期間中 {range}・低いほうから {rankInRange(values, now)}% の位置</small></li>;
  };
  const config: ChartConfiguration = {
    type: "line",
    data: {
      labels: rows.map((r) => r.date),
      datasets: [
        { label: "PER（倍）", data: rows.map((r) => r.per), borderColor: "#f5c542", borderWidth: 1.5, pointRadius: 0, yAxisID: "y", spanGaps: false },
        { label: "PBR（倍）", data: rows.map((r) => r.pbr), borderColor: "#b48cff", borderWidth: 1.5, pointRadius: 0, yAxisID: "y2", spanGaps: false },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
      scales: { x: AXIS, y: { ...AXIS, position: "left" }, y2: { ...AXIS, position: "right", grid: { display: false } } },
    },
  };
  return (
    <section className="live-block">
      <h3>指標の推移（{rows[0].date.slice(0, 7)}〜） <small className="src">信用情報DB</small></h3>
      <ul className="event-list">
        {line("PER（実績）", "per", "倍", 1)}
        {line("PBR", "pbr", "倍", 2)}
        {line("ROE", "roe", "%", 1)}
        {line("時価総額", "mktCap", "", 0)}
      </ul>
      <div className="live-canvas short"><ChartCanvas config={config} /></div>
      <p className="muted small">{last.date} 時点。グラフは週に1日ずつ（赤字などで PER が出ない期間は線が切れます）。過去の中での位置を示すだけで、高い・安いの判断をするものではありません。</p>
    </section>
  );
}

export default function DbStockPanel({ saved, alert, loading, message }: {
  saved: Saved<DbStockApi> | undefined;
  alert: MarginAlert | undefined;
  loading: boolean;
  message: string;
}) {
  const alertBox = alert && (
    <div className="notice notice-alert">
      <b>{alert.reasons.join("・") || "日々公表"}</b> の対象です（{alert.appDate} 申込分・{alert.pubDate} 公表）。<br />
      信用買い残 {formatNum(alert.longOut)}株（前日比 {signed(alert.longChg)}）／ 売り残 {formatNum(alert.shortOut)}株（前日比 {signed(alert.shortChg)}）
    </div>
  );

  if (!saved) {
    return (
      <section className="live-block">
        <h3>信用の売買内訳（毎日） <small className="src">信用情報DB</small></h3>
        {alertBox}
        {loading
          ? <p className="live-loading muted">信用情報データベースを読んでいます…</p>
          : <p className="empty small">{message || "信用情報データベースは、自分のパソコンで npm run dev を動かし、.env.local の KABU_DB_DIR があるときに表示します。"}</p>}
      </section>
    );
  }

  const rows = saved.data.trades;
  const last = rows[rows.length - 1];
  // 直近20日の「新規買い − 返済売り」… プラスなら信用買い残が増える向き（目安）
  let net20 = 0;
  for (const r of rows.slice(-20)) net20 += r.newBuy - r.closeSell;
  const tradeConfig: ChartConfiguration = {
    type: "line",
    data: {
      labels: rows.map((r) => r.date),
      datasets: [
        { label: "新規買い", data: rows.map((r) => okuYen(r.newBuy)), borderColor: "#ff4d5e", borderWidth: 1.5, pointRadius: 0 },
        { label: "返済売り", data: rows.map((r) => okuYen(r.closeSell)), borderColor: "#ffa3ab", borderWidth: 1.2, pointRadius: 0, borderDash: [4, 3] },
        { label: "新規売り", data: rows.map((r) => okuYen(r.newSell)), borderColor: "#3d8bff", borderWidth: 1.5, pointRadius: 0 },
        { label: "返済買い", data: rows.map((r) => okuYen(r.closeBuy)), borderColor: "#9cc2ff", borderWidth: 1.2, pointRadius: 0, borderDash: [4, 3] },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
      scales: { x: AXIS, y: { ...AXIS, title: { display: true, text: "億円", color: "#8a93a6" } } },
    },
  };
  const shorts = saved.data.shorts || [];

  return (
    <>
      <section className="live-block">
        <h3>信用の売買内訳（毎日） <small className="src">信用情報DB</small></h3>
        {alertBox}
        <div className="margin-summary">
          <div><span className="muted">新規買い</span><b className="up">{formatYen(last.newBuy)}</b></div>
          <div><span className="muted">返済売り</span><b>{formatYen(last.closeSell)}</b></div>
          <div><span className="muted">新規売り</span><b className="down">{formatYen(last.newSell)}</b></div>
          <div><span className="muted">返済買い</span><b>{formatYen(last.closeBuy)}</b></div>
        </div>
        <p className="muted small">{last.date} の売買代金。直近20日の「新規買い − 返済売り」は <b className={net20 >= 0 ? "up" : "down"}>{formatYen(net20, true)}</b>（プラスなら信用買い残が増える向きの目安）。</p>
        <div className="live-canvas short"><ChartCanvas config={tradeConfig} /></div>
      </section>

      <section className="live-block">
        <h3>空売り残高の報告 <small className="src">信用情報DB</small></h3>
        {shorts.length > 0 ? (
          <>
            <table className="db-table">
              <thead><tr><th>機関</th><th>割合</th><th>前回比</th><th>計算日</th></tr></thead>
              <tbody>
                {shorts.map((r) => {
                  const diff = r.prevRatio != null ? r.ratio - r.prevRatio : null;
                  return (
                    <tr key={`${r.name}|${r.fund}`}>
                      <td>{r.name}{r.fund && r.fund !== "-" && <><br /><small className="muted">{r.fund}</small></>}</td>
                      <td className="num">{formatNum(r.ratio, 2)}%</td>
                      <td className={`num ${upDown(diff)}`}>{diff == null ? "—" : `${signed(diff, 2)}pt`}</td>
                      <td className="num">{r.calcDate}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="muted small">発行済株式数の 0.5% 以上の空売りをしている機関の報告（直近180日、機関ごとに最新）。割合の大きい順。</p>
          </>
        ) : <p className="empty small">直近180日に、空売り残高の報告（0.5% 以上）はありません。</p>}
      </section>

      {saved.data.events && (
        <section className="live-block">
          <h3>決算・配当の予定 <small className="src">信用情報DB</small></h3>
          <ul className="event-list"><EventLines earnings={saved.data.events.earnings} dividends={saved.data.events.dividends} /></ul>
        </section>
      )}

      <Valuation data={saved.data} />
      <p className="muted small">信用情報DB から保存：{formatDate(saved.savedAt)}（localStorage の <code>kabuDash_dbCache</code>）</p>
    </>
  );
}
