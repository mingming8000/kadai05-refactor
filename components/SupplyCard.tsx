"use client";
// ⑦-2 市場の需給（js-app の ts/db.ts の renderSupply・drawSupplyCharts）
//   全銘柄の信用残の合計と、投資部門別の売買差額（信用情報データベースから）
import type { ChartConfiguration } from "chart.js";
import type { DbMarketApi, Saved } from "@/lib/types";
import { AXIS, formatDate, formatNum, okuYen, signed } from "@/lib/format";
import ChartCanvas from "./ChartCanvas";

export default function SupplyCard({ saved, message }: { saved: Saved<DbMarketApi> | undefined; message: string }) {
  if (!saved || saved.data.margin.length === 0) {
    return (
      <section className="card card-supply glow">
        <div className="card-head"><h2>市場の需給</h2></div>
        <p className="empty small">{message || "信用残の合計と投資部門別の売買は、自分のパソコンで npm run dev を動かし、信用情報データベースがあるときに表示します。"}</p>
      </section>
    );
  }
  const { margin, investors } = saved.data;
  const last = margin[margin.length - 1];
  const prev = margin[margin.length - 2];
  const week = investors[investors.length - 1];
  const longChg = prev ? okuYen(last.longVal - prev.longVal) : null;
  const shortChg = prev ? okuYen(last.shortVal - prev.shortVal) : null;
  const rows: [string, number][] = week
    ? [["海外投資家", week.foreign], ["個人", week.individual], ["信託銀行", week.trustBank], ["投資信託", week.invTrust], ["自己（証券会社）", week.prop]]
    : [];

  const marginConfig: ChartConfiguration = {
    type: "line",
    data: {
      labels: margin.map((m) => m.date),
      datasets: [
        { label: "買い残（兆円）", data: margin.map((m) => m.longVal / 1e12), borderColor: "#ff4d5e", borderWidth: 2, pointRadius: 0, yAxisID: "y" },
        { label: "売り残（兆円）", data: margin.map((m) => m.shortVal / 1e12), borderColor: "#3d8bff", borderWidth: 2, pointRadius: 0, yAxisID: "y2" },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
      scales: { x: AXIS, y: { ...AXIS, position: "left" }, y2: { ...AXIS, position: "right", grid: { display: false } } },
    },
  };
  const invConfig: ChartConfiguration = {
    type: "bar",
    data: {
      labels: investors.map((w) => w.enDate.slice(5)),
      datasets: [
        { label: "海外投資家（億円）", data: investors.map((w) => w.foreign), backgroundColor: "rgba(245,197,66,0.8)", borderRadius: 2 },
        { label: "個人（億円）", data: investors.map((w) => w.individual), backgroundColor: "rgba(180,140,255,0.8)", borderRadius: 2 },
      ],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
      scales: { x: AXIS, y: AXIS },
    },
  };

  return (
    <section className="card card-supply glow">
      <div className="card-head">
        <h2>市場の需給</h2>
        <span className="muted">信用残 {last.date}・投資部門別 {week ? week.enDate : "—"} の週</span>
      </div>
      <div className="supply-cols">
        <div>
          <h3 className="links-title">信用残（全銘柄の合計）</h3>
          <div className="margin-summary">
            <div><span className="muted">買い残</span><b className="up">{formatNum(last.longVal / 1e12, 3)}兆円</b><small>前日比 {signed(longChg)}億円</small></div>
            <div><span className="muted">売り残</span><b className="down">{formatNum(last.shortVal / 1e12, 3)}兆円</b><small>前日比 {signed(shortChg)}億円</small></div>
            <div><span className="muted">信用倍率（金額）</span><b>{formatNum(last.longVal / last.shortVal, 2)}倍</b><small>{formatNum(last.count)} 銘柄</small></div>
          </div>
          <div className="live-canvas short"><ChartCanvas config={marginConfig} /></div>
        </div>
        <div>
          <h3 className="links-title">投資部門別の売買差額（東証・名証、プラス＝買い越し）</h3>
          <ul className="investor-list">
            {rows.map(([name, v]) => <li key={name}><span>{name}</span><b className={v >= 0 ? "up" : "down"}>{signed(v)}億円</b></li>)}
          </ul>
          <p className="muted small">{week ? `${week.stDate}〜${week.enDate} の週（${week.pubDate} 公表）` : ""}</p>
          <div className="live-canvas short"><ChartCanvas config={invConfig} /></div>
        </div>
      </div>
      <p className="note">出典：信用情報データベース（J-Quants・JPX のデータを自分のパソコンに保存したもの）。保存：{formatDate(saved.savedAt)}。自分のパソコンだけで表示し、公開版には出しません。</p>
    </section>
  );
}
