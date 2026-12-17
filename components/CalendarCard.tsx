"use client";
// ⑦-3 決算・配当の予定（ウォッチリスト全体。js-app の ts/db.ts の renderCalendar）
//   近い日の順に並べ、押すとその銘柄を選んで詳細へスクロールする
import type { DbCalendarItem, Saved, Stock } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { EventLines } from "./DbStockPanel";

export default function CalendarCard({ saved, stocks, onPick }: { saved: Saved<DbCalendarItem[]> | undefined; stocks: Stock[]; onPick: (code: string) => void }) {
  const findStock = (code: string) => stocks.find((s) => s.code === code);
  // 決算と配当の早いほうの日付
  const firstDate = (it: DbCalendarItem): string => [it.earnings ? it.earnings.date : "9999", it.dividend ? it.dividend.exDate : "9999"].sort()[0];
  const items = saved ? saved.data.filter((it) => findStock(it.code)).sort((a, b) => firstDate(a).localeCompare(firstDate(b))) : [];

  function pick(code: string) {
    onPick(code);
    document.getElementById("detail")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <section className="card card-calendar glow">
      <div className="card-head">
        <h2>決算・配当の予定</h2>
        <span className="muted">ウォッチリスト</span>
      </div>
      {!saved ? (
        <p className="empty small">決算発表予定日と配当の基準日は、自分のパソコンで npm run dev を動かし、信用情報データベースがあるときに表示します。</p>
      ) : (
        <>
          <ul className="cal-list">
            {items.map((it) => (
              <li key={it.code} className="cal-item" onClick={() => pick(it.code)}>
                <div className="cal-name"><span className="stock-code">{it.code}</span> {findStock(it.code)?.name}</div>
                <ul className="event-list"><EventLines earnings={it.earnings} dividends={it.dividend ? [it.dividend] : []} /></ul>
              </li>
            ))}
            {items.length === 0 && <li className="empty small">ウォッチリストに銘柄を入れると、ここに並びます。</li>}
          </ul>
          <p className="note">配当は、権利落ち日の前の営業日までに持っていると、その回の配当を受け取る権利があります（予想は変わることがあります）。保存：{formatDate(saved.savedAt)}</p>
        </>
      )}
    </section>
  );
}
