"use client";
// ⓪ 代表指数（js-app の renderIndices・指数の入力ダイアログ・指数ごとのメモ）
//   値のある指数はカード（1段の細い帯）に、まだ記録していない指数は見出しの横の小さなボタンにする
import { useState, type FormEvent } from "react";
import type { IndexDef, IndexNote, IndexRecord } from "@/lib/types";
import { formatDate, formatNum, numOrNull } from "@/lib/format";
import { sparkPoints } from "@/lib/indices";
import Dialog from "./Dialog";

function Sparkline({ history }: { history: IndexRecord["history"] | undefined }) {
  const s = sparkPoints(history);
  if (!s) return null;
  return (
    <svg className={`spark ${s.up ? "up" : "down"}`} viewBox="0 0 160 40" preserveAspectRatio="none">
      <polyline points={s.points} />
    </svg>
  );
}

export default function IndexCard({ cards, indexNotes, nikkeiSavedAt, onInput, onMemo }: {
  cards: { def: IndexDef; d: IndexRecord | undefined }[];
  indexNotes: Record<string, IndexNote[]>;
  nikkeiSavedAt: string | null;
  onInput: (id: string) => void; // 値を記録するダイアログを開く
  onMemo: (id: string) => void; // メモのダイアログを開く
}) {
  const shown = cards.filter((c) => c.d && c.d.value != null);
  const pills = cards.filter((c) => !c.d || c.d.value == null);
  return (
    <section className="card card-indices glow">
      <div className="card-head">
        <h2>代表指数</h2>
        <div className="idx-add">
          {pills.length > 0 && <span className="muted">記録する：</span>}
          {pills.map(({ def }) => <button key={def.id} className="pill" type="button" onClick={() => onInput(def.id)}>＋{def.name}</button>)}
        </div>
      </div>
      <div className="indices">
        {shown.map(({ def, d }) => {
          if (!d) return null;
          const memoCount = (indexNotes[def.id] || []).length;
          const change = d.change;
          const prev = change != null ? d.value - change : null;
          const pct = change != null && prev ? (change / prev) * 100 : null;
          const cls = change == null ? "" : change > 0 ? "up" : change < 0 ? "down" : "";
          const sign = change != null && change > 0 ? "+" : "";
          const link = def.links[0];
          return (
            <div key={def.id} className="idx" title={`${def.name}　${formatDate(d.updatedAt)}${d.auto ? `（${d.source} から自動${d.realtime ? "・取引時間中は1分ごとに更新" : ""}）` : " 記録"}`}>
              <div className="idx-head">
                {link ? <a className="idx-name" href={link.url} target="_blank" rel="noopener">{def.name}</a> : <span className="idx-name">{def.name}</span>}
                {d.auto && <span className="dot-auto" aria-label="自動"></span>}
                {d.sample && <span className="chip chip-sample">サンプル</span>}
                <button className={`memo-btn ${memoCount ? "has" : ""}`} type="button" title={`${def.name}のメモ`} onClick={() => onMemo(def.id)}>📝{memoCount || ""}</button>
                {!d.auto && <button className="link-btn" type="button" onClick={() => onInput(def.id)}>入力</button>}
              </div>
              <div className="idx-row">
                <div>
                  <div className="idx-value">{formatNum(d.value, def.digits)}</div>
                  <div className={`idx-change ${cls}`}>{change != null ? `${sign}${formatNum(change, def.digits)}（${sign}${formatNum(pct, 2)}%）` : "前日比 —"}</div>
                  {d.realtime && <div className="idx-time">{formatDate(d.updatedAt).slice(5)} 時点{nikkeiSavedAt ? "（前回の値）" : ""}</div>}
                  {d.foot && <div className="idx-time">{d.foot}</div>}
                </div>
                <Sparkline history={d.history} />
              </div>
            </div>
          );
        })}
        {shown.length === 0 && <p className="empty small">右上のボタンから、日経平均などの値を記録できます。記録するたびに推移の線がのびます。</p>}
      </div>
    </section>
  );
}

// ---------- 指数の値を入力（ダイアログ） ----------
function IndexForm({ def, record, onSave, onCancel }: { def: IndexDef; record: IndexRecord | undefined; onSave: (value: number, change: number | null) => void; onCancel: () => void }) {
  const [value, setValue] = useState(record ? String(record.value) : "");
  const [change, setChange] = useState(record && record.change != null ? String(record.change) : "");
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(Number(value), numOrNull(change));
  }
  return (
    <form onSubmit={submit}>
      <h2>{def.name} を記録</h2>
      <div className="form-grid">
        <label>現在値<input type="number" step="any" required value={value} onChange={(e) => setValue(e.target.value)} /></label>
        <label>前日比（プラス・マイナス）<input type="number" step="any" placeholder="-120.5" value={change} onChange={(e) => setChange(e.target.value)} /></label>
      </div>
      <p className="note">
        値は {def.links.map((l, i) => <span key={l.url}>{i > 0 && "・"}<a href={l.url} target="_blank" rel="noopener">{l.name}</a></span>)} などで確認して入力します。保存した日時と値は履歴として残り、カードの線グラフになります。
      </p>
      <div className="form-actions">
        <button className="btn btn-ghost" type="button" onClick={onCancel}>やめる</button>
        <button className="btn btn-primary" type="submit">記録する</button>
      </div>
    </form>
  );
}

export function IndexInputDialog({ def, record, onSave, onClose }: { def: IndexDef | null; record: IndexRecord | undefined; onSave: (value: number, change: number | null) => void; onClose: () => void }) {
  return (
    <Dialog open={!!def} onClose={onClose}>
      {def && <IndexForm def={def} record={record} onSave={onSave} onCancel={onClose} />}
    </Dialog>
  );
}

// ---------- 指数ごとのメモ（ダイアログ） ----------
export function IndexMemoDialog({ title, notes, open, onAdd, onEdit, onDelete, onClose }: {
  title: string;
  notes: IndexNote[];
  open: boolean;
  onAdd: (text: string) => void;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const sorted = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim());
    setText("");
  }
  return (
    <Dialog open={open} onClose={onClose}>
      <div className="search-head">
        <h2>{title} のメモ</h2>
        <button className="icon-btn" type="button" aria-label="閉じる" onClick={onClose}>×</button>
      </div>
      <form className="comment-form" onSubmit={submit}>
        <textarea rows={3} placeholder="例：日銀会合の前で様子見。25日線を割ったら注意" required value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary" type="submit">メモする</button>
      </form>
      <ul className="comments memo-list">
        {sorted.map((c) => (
          <li key={c.id} className="comment">
            <div className="comment-meta">
              <time>{formatDate(c.createdAt)}</time>
              {c.updatedAt && <span className="edited">（{formatDate(c.updatedAt)} 編集）</span>}
              <span className="comment-actions">
                <button className="link-btn" type="button" onClick={() => onEdit(c.id)}>編集</button>
                <button className="link-btn danger" type="button" onClick={() => onDelete(c.id)}>削除</button>
              </span>
            </div>
            <p className="comment-text">{c.text}</p>
          </li>
        ))}
        {sorted.length === 0 && <li className="empty small">まだメモはありません。相場の見立てや、気づいたことを残しておきましょう。</li>}
      </ul>
    </Dialog>
  );
}
