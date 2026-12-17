"use client";
// 銘柄を探して追加（JPX の上場銘柄一覧。js-app の openSearch・renderResults）
//   銘柄一覧（public/data/stocks_jpx.json・約450KB）は、はじめて開いたときに fetch で読む（$.getJSON と同じ）
//   検索の文字と4つの条件は useState で持ち、結果は「状態から計算する」だけにする（作り直す関数はいらない）
import { useEffect, useRef, useState } from "react";
import type { AppData } from "@/lib/types";
import { normalize } from "@/lib/format";
import Dialog from "./Dialog";

// 上場銘柄1つ（key は検索しやすい形にそろえた「コード 社名」）
export interface MasterRow {
  code: string;
  name: string;
  market: string;
  sector33: string;
  sector17: string;
  scale: string;
  key: string;
}

const LIMIT = 100;
const unique = (values: string[]) => [...new Set(values.filter((v) => v))];

function Select({ label, all, values, value, onChange }: { label: string; all: string; values: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {values.map((v) => <option key={v}>{v}</option>)}
      </select>
    </label>
  );
}

export default function SearchDialog({ open, onClose, app, isAdded, onAdd, onManual }: {
  open: boolean;
  onClose: () => void;
  app: AppData;
  isAdded: (code: string) => boolean;
  onAdd: (m: MasterRow) => void;
  onManual: () => void;
}) {
  const [master, setMaster] = useState<MasterRow[] | null>(null); // 上場銘柄の配列（はじめて開いたときに読み込む）
  const [date, setDate] = useState("");
  const [failed, setFailed] = useState(false);
  const [word, setWord] = useState("");
  const [market, setMarket] = useState("");
  const [s33, setS33] = useState("");
  const [s17, setS17] = useState("");
  const [scale, setScale] = useState("");

  // 開いたら検索欄にカーソルを置く（js-app の $("#sKeyword").trigger("focus")）
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // はじめて開いたときだけ、銘柄一覧を読む
  useEffect(() => {
    if (!open || master) return;
    fetch("/data/stocks_jpx.json")
      .then((res) => res.json())
      .then((data: { date: string; items: string[][] }) => {
        // [code, name, market, sector33, sector17, scale] の配列 → オブジェクトの配列に
        setMaster(data.items.map((r) => ({ code: r[0], name: r[1], market: r[2], sector33: r[3], sector17: r[4], scale: r[5], key: normalize(r[0] + " " + r[1]) })));
        setDate(data.date);
      })
      .catch(() => setFailed(true));
  }, [open, master]);

  const w = normalize(word.trim());
  const filtered = !master || (!w && !market && !s33 && !s17 && !scale) ? null : master.filter((m) =>
    (!w || m.key.includes(w)) &&
    (!market || m.market === market) &&
    (!s33 || m.sector33 === s33) &&
    (!s17 || m.sector17 === s17) &&
    (!scale || m.scale === scale)
  );

  let info = "";
  if (failed) info = "data/stocks_jpx.json を読めませんでした。";
  else if (!master) info = "銘柄一覧を読み込み中…";
  else if (!filtered) info = `${master.length.toLocaleString()} 銘柄から検索できます。社名・コードを入れるか、条件を選んでください。`;
  else info = filtered.length > LIMIT ? `${filtered.length} 件見つかりました（先頭 ${LIMIT} 件を表示。条件を足すと絞り込めます）` : `${filtered.length} 件見つかりました`;

  return (
    <Dialog open={open} onClose={onClose} className="dialog dialog-wide">
      <div className="search-head">
        <h2>銘柄を探して追加</h2>
        <button className="icon-btn" type="button" aria-label="閉じる" onClick={onClose}>×</button>
      </div>
      <input className="search-input" type="search" placeholder="社名・コードで検索（例：トヨタ、7203、とよた）" autoComplete="off" ref={inputRef} value={word} onChange={(e) => setWord(e.target.value)} />
      <div className="filters">
        <Select label="市場区分" all="すべての市場" values={unique((master || []).map((m) => m.market))} value={market} onChange={setMarket} />
        <Select label="33業種" all="すべての33業種" values={app.sectors33} value={s33} onChange={setS33} />
        <Select label="17業種" all="すべての17業種" values={unique((master || []).map((m) => m.sector17).sort())} value={s17} onChange={setS17} />
        <Select label="規模（TOPIX）" all="すべての規模" values={["TOPIX Core30", "TOPIX Large70", "TOPIX Mid400", "TOPIX Small 1", "TOPIX Small 2"]} value={scale} onChange={setScale} />
      </div>
      <p className="muted">{info}</p>
      <ul className="results">
        {(filtered || []).slice(0, LIMIT).map((m) => {
          const added = isAdded(m.code);
          return (
            <li key={m.code} className="result">
              <span className="stock-code">{m.code}</span>
              <span className="result-name">{m.name}</span>
              <span className="result-tags">
                <span className="chip">{m.market}</span>{" "}
                {m.sector33 && <><span className="chip chip-sector">{m.sector33}</span>{" "}</>}
                {m.scale && <span className="chip">{m.scale.replace("TOPIX ", "")}</span>}
              </span>
              <button className={`btn ${added ? "btn-ghost" : "btn-primary"}`} type="button" disabled={added} onClick={() => onAdd(m)}>
                {added ? "追加済み" : "追加"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="note">
        銘柄一覧：<a href="https://www.jpx.co.jp/markets/statistics-equities/misc/01.html" target="_blank" rel="noopener">JPX 東証上場銘柄一覧</a>（{date} 時点）を <code>public/data/stocks_jpx.json</code> にして <code>fetch</code> で読み込んでいます。
        一覧にない銘柄は <button className="link-btn" type="button" onClick={onManual}>手入力で追加</button>
      </p>
    </Dialog>
  );
}
