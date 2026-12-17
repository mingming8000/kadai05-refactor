"use client";
// =========================================================
// 株ダッシュボード（Next.js版）の本体。js-app の main.ts にあたる
//   js-app：変数（stocks など）を書き換えたら renderAll() を呼び、$("#…").html(…) で画面を作り直す
//   Next.js：変数を useState の「状態」にして、setStocks(…) で変える → React が画面を描き直す
//   localStorage への保存は、状態が変わったあとに useEffect で行う
// =========================================================
import { useEffect, useState } from "react";
import type { AppData, IndexNote, IndexRecord, OmikujiItem, QuizQuestion, Stock, StockComment } from "@/lib/types";
import { KEYS, loadJson, saveJson } from "@/lib/storage";
import StockList from "./StockList";
import StockDetail from "./StockDetail";
import Timeline from "./Timeline";
import LivePanel from "./LivePanel";
import PerChart from "./PerChart";
import { useStockLive } from "@/lib/useStockLive";
import { useMarket } from "@/lib/useMarket";
import { useDb } from "@/lib/useDb";
import { autoIndexRecords, indexCards } from "@/lib/indices";
import IndexCard, { IndexInputDialog, IndexMemoDialog } from "./IndexCard";
import Heatmap from "./Heatmap";
import DbStockPanel from "./DbStockPanel";
import SupplyCard from "./SupplyCard";
import CalendarCard from "./CalendarCard";
import ScreenCard from "./ScreenCard";
import { NoteCard, OmikujiCard, QuizCard } from "./PlayCards";
import SearchDialog, { type MasterRow } from "./SearchDialog";
import StockFormDialog, { type StockFormValues } from "./StockFormDialog";

export interface DashboardProps {
  app: AppData; // public/data/app.json（サーバーで読んで渡す）
  quiz: QuizQuestion[];
  omikuji: OmikujiItem[];
  sector33: { date: string; sectors: { name: string; change: number }[] };
}

// 新しい銘柄（数値は空。あとで「数値を更新」か自動取得で入る）
function newStock(code: string, name: string, extra: Partial<Stock> = {}): Stock {
  return {
    code, name, ...extra,
    price: null, eps: null, bps: null, marginBuy: null, marginSell: null,
    favorite: false, sample: false, updatedAt: null, comments: [], news: [],
  };
}

export default function Dashboard({ app, quiz, omikuji, sector33 }: DashboardProps) {
  // ---------- 自分のデータ（localStorage から読んで、状態にする） ----------
  //   この部品はブラウザの中だけで動く（DashboardLoader の ssr: false）ので、最初の値で localStorage を読める
  const [stocks, setStocks] = useState<Stock[]>(() => loadJson<Stock[]>(KEYS.stocks, []));
  const [selectedCode, setSelectedCode] = useState<string | null>(() => localStorage.getItem(KEYS.selected) || loadJson<Stock[]>(KEYS.stocks, [])[0]?.code || null);
  const [indices, setIndices] = useState<Record<string, IndexRecord>>(() => loadJson(KEYS.indices, {}));
  const [indexNotes, setIndexNotes] = useState<Record<string, IndexNote[]>>(() => loadJson(KEYS.indexNotes, {}));
  const [word, setWord] = useState(""); // ヘッダーの絞り込み
  const [searchOpen, setSearchOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null); // フォームで編集中の銘柄コード（新規なら null）
  const [flashId, setFlashId] = useState<number | null>(null);
  const [inputIndexId, setInputIndexId] = useState<string | null>(null); // 値を記録している指数
  const [memoIndexId, setMemoIndexId] = useState<string | null>(null); // メモを開いている指数

  // 状態が変わったら localStorage に保存する（js-app の saveStocks() などにあたる）
  useEffect(() => saveJson(KEYS.stocks, stocks), [stocks]);
  useEffect(() => localStorage.setItem(KEYS.selected, selectedCode || ""), [selectedCode]);
  useEffect(() => saveJson(KEYS.indices, indices), [indices]);
  useEffect(() => saveJson(KEYS.indexNotes, indexNotes), [indexNotes]);

  // カードにマウスを乗せると、マウスの位置に光が付いてくる（Linear 風。js-app と同じ）
  useEffect(() => {
    function move(e: MouseEvent) {
      const card = (e.target as HTMLElement).closest?.(".glow") as HTMLElement | null;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      card.style.setProperty("--my", `${e.clientY - rect.top}px`);
    }
    document.addEventListener("mousemove", move);
    return () => document.removeEventListener("mousemove", move);
  }, []);

  const findStock = (code: string | null) => stocks.find((s) => s.code === code);
  const selected = findStock(selectedCode);
  // API の値（株価・業績・信用残・適時開示）。選んだ銘柄を取りに行く（lib/useStockLive.ts）
  const live = useStockLive(selectedCode);
  const withLive = live.withLive;
  // 指数・33業種・日経平均（lib/useMarket.ts）と、信用情報データベース（lib/useDb.ts）
  const { market, marketSavedAt, nikkei, nikkeiSavedAt } = useMarket();
  const db = useDb(stocks.map((s) => s.code), selectedCode);

  // ---------- 代表指数 ----------
  const cards = indexCards(app, autoIndexRecords(market, nikkei, db.cache.derivatives?.data ?? null), indices);
  const indexName = (id: string) => cards.find((c) => c.def.id === id)?.def.name ?? id;
  const inputDef = app.indices.find((x) => x.id === inputIndexId) || null;

  function saveIndex(value: number, change: number | null) {
    if (!inputIndexId) return;
    const now = new Date().toISOString();
    const old = indices[inputIndexId];
    // サンプルの履歴は、自分の記録を始めたら消す
    const history = [...(!old || old.sample ? [] : old.history || []), { at: now, value }];
    setIndices({ ...indices, [inputIndexId]: { value, change, updatedAt: now, sample: false, history: history.slice(-60) } });
    setInputIndexId(null);
  }

  // 指数ごとのメモ（{ nk225: [{ id, text, createdAt, updatedAt }], ... }）
  const memos = memoIndexId ? indexNotes[memoIndexId] || [] : [];
  function setMemos(next: IndexNote[]) {
    if (memoIndexId) setIndexNotes({ ...indexNotes, [memoIndexId]: next });
  }
  function addMemo(text: string) {
    const now = new Date();
    setMemos([...memos, { id: now.getTime(), text, createdAt: now.toISOString(), updatedAt: null }]);
  }
  function editMemo(id: number) {
    const c = memos.find((x) => x.id === id);
    if (!c) return;
    const text = prompt("メモを編集", c.text);
    if (text === null || text.trim() === "" || text.trim() === c.text) return;
    setMemos(memos.map((x) => (x.id === id ? { ...x, text: text.trim(), updatedAt: new Date().toISOString() } : x)));
  }
  function deleteMemo(id: number) {
    if (!confirm("このメモを削除しますか？")) return;
    setMemos(memos.filter((x) => x.id !== id));
  }

  // 選んでいる銘柄を、関数 fn で直した新しい配列にする（配列を直接書き換えず、作り直して setStocks に渡す）
  function updateSelected(fn: (s: Stock) => Stock) {
    setStocks(stocks.map((s) => (s.code === selectedCode ? fn(s) : s)));
  }

  function select(code: string) {
    setSelectedCode(code);
    setFlashId(null);
  }

  // ---------- 銘柄の追加・更新・削除 ----------
  function saveForm(code: string, values: StockFormValues): boolean {
    const existing = findStock(code);
    if (existing && editingCode !== code) {
      alert(`${code} はもう登録されています。「数値を更新」から直してください。`);
      return false;
    }
    if (existing) {
      setStocks(stocks.map((s) => (s.code === code ? { ...s, ...values } : s))); // 上書き（コメントやニュースはそのまま）
    } else {
      setStocks([...stocks, { code, ...values, favorite: false, comments: [], news: [] }]);
    }
    setSelectedCode(code);
    setFormOpen(false);
    return true;
  }

  function addFromMaster(m: MasterRow) {
    if (findStock(m.code)) return;
    setStocks([...stocks, newStock(m.code, m.name, { sector33: m.sector33, market: m.market, scale: m.scale })]);
    setSelectedCode(m.code);
  }

  function deleteSelected() {
    if (!selected) return;
    if (!confirm(`${selected.code} ${selected.name} を削除しますか？コメントとニュースメモも消えます。`)) return;
    const rest = stocks.filter((x) => x.code !== selected.code);
    setStocks(rest);
    setSelectedCode(rest[0] ? rest[0].code : null);
  }

  // サンプルを入れる（銘柄と、代表指数の5日分の推移）
  function loadSample() {
    const now = new Date().toISOString();
    const sample = app.sampleStocks.map((s) => ({ ...s, favorite: false, sample: true, updatedAt: now, comments: [], news: [] }));
    setStocks(sample);
    setSelectedCode(sample[0]?.code || null);
    const next = { ...indices };
    for (const id in app.sampleIndices) {
      const values = app.sampleIndices[id];
      const history = values.map((v, i) => ({ at: new Date(Date.now() - (values.length - 1 - i) * 86400000).toISOString(), value: v }));
      const last = values[values.length - 1];
      next[id] = { value: last, change: Number((last - values[values.length - 2]).toFixed(2)), updatedAt: now, sample: true, history };
    }
    setIndices(next);
  }

  // ---------- コメントとニュースメモ ----------
  function addComment(text: string) {
    const now = new Date();
    const c: StockComment = { id: now.getTime(), text, createdAt: now.toISOString(), updatedAt: null }; // 書いた時刻のミリ秒を ID にする
    updateSelected((s) => ({ ...s, comments: [...s.comments, c] }));
  }
  function editComment(id: number) {
    const c = selected?.comments.find((x) => x.id === id);
    if (!c) return;
    const text = prompt("コメントを編集", c.text);
    if (text === null || text.trim() === "" || text.trim() === c.text) return;
    updateSelected((s) => ({ ...s, comments: s.comments.map((x) => (x.id === id ? { ...x, text: text.trim(), updatedAt: new Date().toISOString() } : x)) }));
  }
  function deleteComment(id: number) {
    if (!confirm("このコメントを削除しますか？")) return;
    updateSelected((s) => ({ ...s, comments: s.comments.filter((x) => x.id !== id) }));
  }
  function addNews(title: string, url: string) {
    const now = new Date();
    updateSelected((s) => ({ ...s, news: [...s.news, { id: now.getTime(), title, url, createdAt: now.toISOString() }] }));
  }
  function deleteNews(id: number) {
    updateSelected((s) => ({ ...s, news: s.news.filter((x) => x.id !== id) }));
  }

  return (
    <>
      {/* 背景のグリッドとオーロラ（飾り） */}
      <div className="bg-grid" aria-hidden="true"></div>
      <div className="bg-aurora" aria-hidden="true"></div>

      <header className="header">
        <div className="brand">
          <span className="brand-mark">▲▼</span>
          <span className="brand-name">株ダッシュボード</span>
          <span className="brand-tag">Next.js版</span>
        </div>
        <input className="search" type="search" placeholder="コード・銘柄名で絞り込み" value={word} onChange={(e) => setWord(e.target.value)} />
        <button className="btn btn-primary" type="button" onClick={() => setSearchOpen(true)}>＋ 銘柄を追加</button>
      </header>

      <main className="bento fade-in">
        <IndexCard cards={cards} indexNotes={indexNotes} nikkeiSavedAt={nikkeiSavedAt} onInput={setInputIndexId} onMemo={setMemoIndexId} />

        <StockList
          stocks={stocks}
          word={word.trim().toLowerCase()}
          selectedCode={selectedCode}
          withLive={withLive}
          alertFor={db.alertFor}
          onSelect={select}
          onClearSearch={() => setWord("")}
          onLoadSample={loadSample}
        />

        <StockDetail
          key={selected?.code} // 銘柄が変わったら、入力欄などを作り直す
          s={selected}
          v={selected && withLive(selected)}
          live={selected ? live.liveFor(selected.code) : null}
          app={app}
          flashId={flashId}
          onFav={() => updateSelected((s) => ({ ...s, favorite: !s.favorite }))}
          onEdit={() => { setEditingCode(selectedCode); setFormOpen(true); }}
          onDelete={deleteSelected}
          onAddComment={addComment}
          onEditComment={editComment}
          onDeleteComment={deleteComment}
          onAddNews={addNews}
          onDeleteNews={deleteNews}
          livePanel={selected && <LivePanel data={live.liveFor(selected.code)} state={live.stateOf(selected.code)} savedAt={live.savedAtShown(selected.code)} />}
          dbPanel={selected && <DbStockPanel saved={db.cache.stocks[selected.code]} alert={db.alertFor(selected.code)} loading={db.stockLoading(selected.code)} message={db.message} />}
        />

        <Timeline
          stocks={stocks}
          indexNotes={indexNotes}
          indexName={indexName}
          onPickStock={(code, id) => { setSelectedCode(code); setFlashId(id); }}
          onPickIndex={setMemoIndexId}
        />

        <Heatmap stocks={stocks} market={market} marketSavedAt={marketSavedAt} sample={sector33} sectorShort={db.cache.sectorShort} />

        <PerChart stocks={stocks} selectedCode={selectedCode} withLive={withLive} />

        <SupplyCard saved={db.cache.market} message={db.message} />
        <CalendarCard saved={db.cache.calendar} stocks={stocks} onPick={select} />
        <ScreenCard stocks={stocks} onAdd={(code, name) => { if (!findStock(code)) setStocks([...stocks, newStock(code, name)]); }} />

        <QuizCard questions={quiz} />
        <OmikujiCard items={omikuji} stockName={selected ? selected.name : null} />
        <NoteCard />
      </main>

      <footer className="footer">
        データの見方を整理するための個人用ツールです。売買の判断をすすめるものではありません。入力した値はこのブラウザの localStorage にだけ保存されます。
      </footer>

      <SearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        app={app}
        isAdded={(code) => !!findStock(code)}
        onAdd={addFromMaster}
        onManual={() => { setSearchOpen(false); setEditingCode(null); setFormOpen(true); }}
      />
      <IndexInputDialog def={inputDef} record={inputIndexId ? indices[inputIndexId] : undefined} onSave={saveIndex} onClose={() => setInputIndexId(null)} />
      <IndexMemoDialog
        open={!!memoIndexId}
        title={memoIndexId ? indexName(memoIndexId) : ""}
        notes={memos}
        onAdd={addMemo}
        onEdit={editMemo}
        onDelete={deleteMemo}
        onClose={() => setMemoIndexId(null)}
      />
      <StockFormDialog
        open={formOpen}
        stock={editingCode ? findStock(editingCode) || null : null}
        app={app}
        onSave={saveForm}
        onClose={() => setFormOpen(false)}
      />
    </>
  );
}
