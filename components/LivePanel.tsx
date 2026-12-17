"use client";
// 株価チャート・業績・信用残・適時開示（js-app の liveHtml・drawLiveCharts）
//   チャートの期間（3か月・6か月・1年）は useState で持つ。js-app の liveRange 変数にあたる
import { useState, type ReactNode } from "react";
import type { ChartConfiguration } from "chart.js";
import type { Part, StockApi } from "@/lib/types";
import { AXIS, formatDate, formatNum, movingAverage } from "@/lib/format";
import { partData } from "@/lib/live";
import type { LiveState } from "@/lib/useStockLive";
import ChartCanvas from "./ChartCanvas";

// 取れたら中身を、取れなかったら理由を出す
function PartView<T>({ part, children }: { part: Part<T>; children: (data: T) => ReactNode }) {
  if (!part.ok) return <p className="empty small">{part.error}</p>;
  return <>{children(part.data)}</>;
}

function Fin({ label, value, unit, digits }: { label: string; value: number | null; unit: string; digits: number }) {
  return <div className="fin"><span className="muted">{label}</span><b>{formatNum(value, digits)}<small>{unit}</small></b></div>;
}

const RANGES = [[63, "3か月"], [126, "6か月"], [250, "1年"]] as const;

export default function LivePanel({ data, state, savedAt }: { data: StockApi | null; state: LiveState; savedAt: string | null }) {
  const [range, setRange] = useState(126); // チャートの期間（営業日の数）

  if (!data) {
    if (state === "loading") return <p className="live-loading muted">株価・業績・信用残を取得中…</p>;
    return (
      <div className="notice">
        <b>株価・業績・信用残・適時開示の自動表示は、<code>npm run dev</code> で動かしているときに使えます。</b><br />
        今はサーバーに届かなかったので、手入力とサンプルの値を表示しています。
      </div>
    );
  }

  // 株価チャート（終値＋25日・75日平均）
  const bars = partData(data.bars);
  let priceConfig: ChartConfiguration | null = null;
  if (bars.length >= 2) {
    const closes = bars.map((b) => b.adjClose);
    const ma25 = movingAverage(closes, 25);
    const ma75 = movingAverage(closes, 75);
    const start = Math.max(0, bars.length - range);
    const up = closes[closes.length - 1] >= closes[start];
    const color = up ? "#ff4d5e" : "#3d8bff";
    priceConfig = {
      type: "line",
      data: {
        labels: bars.slice(start).map((b) => b.date),
        datasets: [
          { label: "終値", data: closes.slice(start), borderColor: color, backgroundColor: up ? "rgba(255,77,94,0.12)" : "rgba(61,139,255,0.12)", fill: true, borderWidth: 2, pointRadius: 0, tension: 0.1 },
          { label: "25日平均", data: ma25.slice(start), borderColor: "#f5c542", borderWidth: 1.3, pointRadius: 0 },
          { label: "75日平均", data: ma75.slice(start), borderColor: "#b48cff", borderWidth: 1.3, pointRadius: 0 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false } },
        scales: { x: AXIS, y: { ...AXIS, position: "right" } },
      },
    };
  }

  // 信用残の推移（本数が多いときは最大40本に間引く）
  const margin = partData(data.margin);
  const step = Math.ceil(margin.length / 40);
  const mRows = margin.filter((_, i) => (margin.length - 1 - i) % step === 0);
  const marginConfig: ChartConfiguration = {
    type: "bar",
    data: {
      labels: mRows.map((r) => r.date),
      datasets: [
        { label: "買い残", data: mRows.map((r) => r.long), backgroundColor: "rgba(255,77,94,0.8)", borderRadius: 2 },
        { label: "売り残", data: mRows.map((r) => r.short), backgroundColor: "rgba(61,139,255,0.8)", borderRadius: 2 },
      ],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
      scales: { x: AXIS, y: AXIS },
    },
  };

  return (
    <>
      {/* 保存しておいた前回の値を出しているときは、そう書いておく */}
      {savedAt && (state === "loading"
        ? <p className="live-loading muted">{formatDate(savedAt)} に保存した前回の値を表示中。最新の値を取得しています…</p>
        : <div className="notice">最新の値が取れなかったため、<b>{formatDate(savedAt)} に保存した前回の値</b>を表示しています（localStorage の <code>kabuDash_liveCache</code>）。</div>)}

      {!data.configured ? (
        <div className="notice"><b>J-Quants の API キーが未設定です。</b> <code>next-app/.env.local</code> に <code>JQUANTS_API_KEY=（キー）</code> と書いて、<code>npm run dev</code> を起動し直してください（適時開示はキーなしで表示しています）。</div>
      ) : (
        <>
          <section className="live-block">
            <h3>株価チャート <small className="src">J-Quants</small></h3>
            <PartView part={data.bars}>
              {() => !priceConfig ? <p className="empty small">日足がありません。</p> : (
                <>
                  <div className="chart-bar">
                    <div className="legend"><span className="lg lg-close">終値</span><span className="lg lg-ma25">25日平均</span><span className="lg lg-ma75">75日平均</span></div>
                    <div className="seg">
                      {RANGES.map(([d, l]) => <button key={d} type="button" className={range === d ? "on" : ""} onClick={() => setRange(d)}>{l}</button>)}
                    </div>
                  </div>
                  <div className="live-canvas"><ChartCanvas config={priceConfig} /></div>
                </>
              )}
            </PartView>
          </section>
          <section className="live-block">
            <h3>業績 <small className="src">J-Quants（決算短信）</small></h3>
            <PartView part={data.fins}>
              {(f) => !f ? <p className="empty small">決算データがありません。</p> : (
                <div className="fins">
                  <Fin label="EPS（実績）" value={f.eps} unit="円" digits={1} />
                  <Fin label="EPS（会社予想）" value={f.feps} unit="円" digits={1} />
                  <Fin label="BPS" value={f.bps} unit="円" digits={0} />
                  <Fin label="売上高" value={f.sales != null ? f.sales / 1e8 : null} unit="億円" digits={0} />
                  <Fin label="営業利益" value={f.op != null ? f.op / 1e8 : null} unit="億円" digits={0} />
                  <Fin label="営業利益（予想）" value={f.fop != null ? f.fop / 1e8 : null} unit="億円" digits={0} />
                  <p className="fins-note muted">最新の開示：{f.discDate}（{f.docType}）。売上高・営業利益は直近の開示の累計値です。</p>
                </div>
              )}
            </PartView>
          </section>
          <section className="live-block">
            <h3>信用残の推移 <small className="src">J-Quants</small></h3>
            <PartView part={data.margin}>
              {(rows) => {
                if (rows.length === 0) return <p className="empty small">信用残のデータがありません。</p>;
                const last = rows[rows.length - 1];
                const first = rows[0];
                const diff = last.long - first.long;
                return (
                  <>
                    <div className="margin-summary">
                      <div><span className="muted">買い残</span><b className="up">{formatNum(last.long)}</b></div>
                      <div><span className="muted">売り残</span><b className="down">{formatNum(last.short)}</b></div>
                      <div><span className="muted">信用倍率</span><b>{last.short > 0 ? formatNum(last.long / last.short, 2) + "倍" : "—"}</b></div>
                      <div><span className="muted">{first.date} からの買い残の増減</span><b className={diff >= 0 ? "up" : "down"}>{diff >= 0 ? "+" : ""}{formatNum(diff)}</b></div>
                    </div>
                    <div className="live-canvas short"><ChartCanvas config={marginConfig} /></div>
                  </>
                );
              }}
            </PartView>
          </section>
        </>
      )}

      <section className="live-block">
        <h3>適時開示（ニュース） <small className="src">TDnet</small></h3>
        <PartView part={data.news}>
          {(news) => news.length === 0 ? <p className="empty small">最近の適時開示はありません。</p> : (
            <ul className="tdnet">
              {news.map((n) => <li key={n.url + n.date}><time>{n.date.slice(0, 16)}</time><a href={n.url} target="_blank" rel="noopener">{n.title}</a></li>)}
            </ul>
          )}
        </PartView>
      </section>
    </>
  );
}
