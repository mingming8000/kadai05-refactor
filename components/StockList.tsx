"use client";
// ① ウォッチリスト（js-app の renderList）
//   $("#stockList").html(html) で作り直していた所を、stocks の配列から <li> を map で並べる形にする
import type { MarginAlert, Stock } from "@/lib/types";
import { calcPer, formatNum } from "@/lib/format";

export default function StockList({ stocks, word, selectedCode, withLive, alertFor, onSelect, onClearSearch, onLoadSample }: {
  stocks: Stock[];
  word: string; // 検索欄の文字（小文字）
  selectedCode: string | null;
  withLive: (s: Stock) => Stock;
  alertFor: (code: string) => MarginAlert | undefined;
  onSelect: (code: string) => void;
  onClearSearch: () => void;
  onLoadSample: () => void;
}) {
  const shown = stocks.filter((s) => !word || s.code.toLowerCase().includes(word) || s.name.toLowerCase().includes(word));
  return (
    <section className="card card-list glow">
      <div className="card-head">
        <h2>ウォッチリスト</h2>
        <span className="muted">
          {word && shown.length < stocks.length ? (
            <>
              {shown.length} / {stocks.length} 銘柄（絞り込み中）{" "}
              <button className="link-btn" type="button" onClick={onClearSearch}>解除</button>
            </>
          ) : (
            `${stocks.length} 銘柄`
          )}
        </span>
      </div>
      <ul className="stock-list">
        {shown.map((s) => {
          const per = calcPer(withLive(s)); // API の値があればそれで計算
          const a = alertFor(s.code);
          return (
            <li key={s.code} className={`stock-item ${s.code === selectedCode ? "is-active" : ""}`} onClick={() => onSelect(s.code)}>
              <span className={`star ${s.favorite ? "on" : ""}`}>★</span>
              <span className="stock-code">{s.code}</span>
              <span className="stock-name">
                {s.name}
                {a && <span className="chip-alert" title={`${a.appDate} 申込分：${a.reasons.join("・")}`}>{a.reasons[0] || "日々公表"}</span>}
              </span>
              <span className="stock-per">{per ? "PER " + formatNum(per, 1) : ""}</span>
              <span className="stock-count">💬 {s.comments.length}</span>
            </li>
          );
        })}
      </ul>
      {stocks.length === 0 && (
        <div className="empty">
          <p>まだ銘柄がありません。</p>
          <button className="btn btn-ghost" type="button" onClick={onLoadSample}>サンプルを入れてみる</button>
        </div>
      )}
    </section>
  );
}
