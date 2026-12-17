"use client";
// ⑥ 33業種の騰落（js-app の loadHeatmap・renderShortHeatmap）
//   ・API（J-Quants）の騰落が取れていればそれ、なければ data/sector33.json のサンプル
//   ・信用情報DB があれば「空売り比率」に切りかえられる（どちらを見ているかは useState の mode）
import { useState, type ReactNode } from "react";
import type { DbSectorShortApi, MarketApi, Saved, Stock } from "@/lib/types";
import { formatDate, formatNum, signed, tileColor } from "@/lib/format";

export default function Heatmap({ stocks, market, marketSavedAt, sample, sectorShort }: {
  stocks: Stock[];
  market: MarketApi | null;
  marketSavedAt: string | null;
  sample: { date: string; sectors: { name: string; change: number }[] };
  sectorShort: Saved<DbSectorShortApi> | undefined;
}) {
  const [mode, setMode] = useState<"change" | "short">("change");
  const mine = (name: string) => stocks.some((s) => s.sector33 === name); // 登録銘柄の業種か
  const live = market && market.sectors && market.sectors.ok ? market.sectors.data : null;

  let date = "";
  let tiles: { name: string; bg: string; value: ReactNode; title?: string }[] = [];
  let note: ReactNode;

  if (mode === "short" && sectorShort) {
    // 業種別の空売り比率（30%〜55% を薄い〜濃い紫で）
    const rows = [...sectorShort.data.items].sort((a, b) => b.ratio - a.ratio);
    tiles = rows.map((row) => {
      const diff = row.prevRatio != null ? row.ratio - row.prevRatio : null;
      const strength = Math.min(Math.max((row.ratio - 30) / 25, 0), 1);
      return {
        name: row.name,
        bg: `rgba(180, 140, 255, ${(0.12 + strength * 0.7).toFixed(2)})`,
        value: <>{formatNum(row.ratio, 1)}%{diff != null && <small>（{signed(diff, 1)}）</small>}</>,
        title: `${row.name}　前日 ${row.prevRatio != null ? formatNum(row.prevRatio, 1) + "%" : "—"}`,
      };
    });
    date = `${sectorShort.data.date}（空売り比率・高い順。かっこは前日 ${sectorShort.data.prevDate} との差）`;
    note = <><span className="chip chip-auto">信用情報DB</span> 空売り比率＝空売りの売買代金 ÷（実需の売り＋空売り）。業種ごとの売りのうち、空売りがどれだけかの割合です。保存：{formatDate(sectorShort.savedAt)}</>;
  } else if (live) {
    // server から本物の騰落が取れていれば、それを使う（上昇率順）
    const rows = [...live.items].sort((a, b) => (b.change ?? -99) - (a.change ?? -99));
    tiles = rows.map((row) => ({
      name: row.name,
      bg: row.change == null ? "rgba(255,255,255,0.04)" : tileColor(row.change),
      value: row.change == null ? "—" : `${row.change > 0 ? "+" : ""}${row.change.toFixed(2)}%`,
    }));
    date = `${live.date}（前日比・上昇率順${marketSavedAt ? `・${formatDate(marketSavedAt)} に保存した前回の値` : ""}）`;
    note = <><span className="chip chip-auto">自動取得 J-Quants</span> 東証業種別指数の終値から計算しています。 <a href="https://kabutan.jp/warning/?mode=9_1" target="_blank" rel="noopener">株探の業種別ランキング</a></>;
  } else {
    // サンプル（data/sector33.json。ページを作るときにサーバーで読んである）
    tiles = sample.sectors.map((row) => ({
      name: row.name,
      bg: tileColor(row.change),
      value: `${row.change > 0 ? "+" : ""}${row.change.toFixed(2)}%`,
      title: `${row.name} ${row.change > 0 ? "+" : ""}${row.change}%`,
    }));
    date = sample.date;
    note = <><span className="chip chip-sample">サンプル値</span> <code>public/data/sector33.json</code> をサーバーで読み込んでいます。実際の騰落は <a href="https://kabutan.jp/warning/?mode=9_1" target="_blank" rel="noopener">株探の業種別ランキング</a> で確認してください。</>;
  }

  return (
    <section className="card card-heatmap glow">
      <div className="card-head">
        <h2>33業種の騰落</h2>
        <span className="muted">{date}</span>
        <div className="seg">
          {sectorShort && (
            <>
              <button type="button" className={mode === "change" ? "on" : ""} onClick={() => setMode("change")}>騰落率</button>
              <button type="button" className={mode === "short" ? "on" : ""} onClick={() => setMode("short")}>空売り比率</button>
            </>
          )}
        </div>
      </div>
      <div className="heatmap">
        {tiles.map((t) => (
          <div key={t.name} className={`tile ${mine(t.name) ? "is-mine" : ""}`} style={{ background: t.bg }} title={t.title}>
            <span className="tile-name">{t.name}</span>
            <span className="tile-value">{t.value}</span>
          </div>
        ))}
      </div>
      <p className="note">{note}</p>
    </section>
  );
}
