"use client";
// ⑦ PER の比較（Chart.js の横棒。js-app の renderChart）。選んでいる銘柄を黄色にする
import type { ChartConfiguration } from "chart.js";
import type { Stock } from "@/lib/types";
import { calcPer } from "@/lib/format";
import ChartCanvas from "./ChartCanvas";

export default function PerChart({ stocks, selectedCode, withLive }: { stocks: Stock[]; selectedCode: string | null; withLive: (s: Stock) => Stock }) {
  const rows = stocks.map(withLive).filter((s) => calcPer(s) !== null); // API の値を重ねてから計算
  const config: ChartConfiguration = {
    type: "bar",
    data: {
      labels: rows.map((s) => `${s.code} ${s.name.slice(0, 6)}`),
      datasets: [{
        label: "PER（倍）",
        data: rows.map((s) => Number((calcPer(s) ?? 0).toFixed(1))),
        backgroundColor: rows.map((s) => (s.code === selectedCode ? "#f5c542" : "rgba(160, 170, 200, 0.55)")),
        borderRadius: 6,
      }],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#8a93a6" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { ticks: { color: "#d7dbe6" }, grid: { display: false } },
      },
    },
  };
  return (
    <section className="card card-chart glow">
      <div className="card-head">
        <h2>PER の比較</h2>
        <span className="muted">株価 ÷ EPS</span>
      </div>
      <div className="chart-wrap"><ChartCanvas config={config} /></div>
    </section>
  );
}
