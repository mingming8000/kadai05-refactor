"use client";
// ④ 最近のコメント（全銘柄のコメントと、指数のメモを新しい順に10件。js-app の renderTimeline）
import type { IndexNote, Stock, StockComment } from "@/lib/types";
import { formatDate } from "@/lib/format";

export default function Timeline({ stocks, indexNotes, indexName, onPickStock, onPickIndex }: {
  stocks: Stock[];
  indexNotes: Record<string, IndexNote[]>;
  indexName: (id: string) => string;
  onPickStock: (code: string, commentId: number) => void; // その銘柄を選んで、コメントまでスクロール
  onPickIndex: (id: string) => void; // 指数のメモ画面を開く
}) {
  // 銘柄のコメントには code、指数のメモには indexId が入る
  const all: { code?: string; indexId?: string; name: string; comment: StockComment }[] = [];
  for (const s of stocks) for (const c of s.comments) all.push({ code: s.code, name: s.name, comment: c });
  for (const id in indexNotes) for (const c of indexNotes[id]) all.push({ indexId: id, name: indexName(id), comment: c });
  all.sort((a, b) => b.comment.createdAt.localeCompare(a.comment.createdAt));

  return (
    <section className="card card-timeline glow">
      <div className="card-head">
        <h2>最近のコメント</h2>
        <span className="muted">全銘柄・新しい順</span>
      </div>
      <ol className="timeline">
        {all.slice(0, 10).map((item) => (
          <li
            key={`${item.indexId || item.code}-${item.comment.id}`}
            className="tl-item"
            onClick={() => (item.indexId ? onPickIndex(item.indexId) : onPickStock(item.code as string, item.comment.id))}
          >
            <time>{formatDate(item.comment.createdAt)}</time>
            <span className="tl-name">
              {item.indexId ? <><span className="tl-kind">指数</span>{item.name}</> : `${item.code} ${item.name}`}
            </span>
            <p>{item.comment.text}</p>
          </li>
        ))}
        {all.length === 0 && <li className="empty small">コメントを書くと、ここに新しい順で並びます。</li>}
      </ol>
    </section>
  );
}
