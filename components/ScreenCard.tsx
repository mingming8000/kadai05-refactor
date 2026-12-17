"use client";
// ⑦-4 テクニカル条件（3段押し目：月足で選び・週足で待ち・日足で入る。js-app の ts/screen.ts）
//   判定はサーバー（lib/server/screen.ts）が python の screen.py を呼んで行う（ルールは固定。ここでは変えない）
//   ・ウォッチリスト … 銘柄ごとの今の状態（銘柄が変わったら判定し直す）
//   ・全銘柄        … 約8分かかるので、ボタンで始め、動いている間は30秒ごとに様子を見る
//   損切り・利確は、ルールで決まる目安。売買をすすめるものではない
import { useEffect, useRef, useState } from "react";
import type { Part, Saved, ScreenItem, ScreenResult, Stock, UniverseScreenApi } from "@/lib/types";
import { KEYS, loadJson, saveJson } from "@/lib/storage";
import { formatDate, formatNum } from "@/lib/format";

interface ScreenCache {
  watch?: Saved<ScreenResult>;
  universe?: Saved<ScreenResult>;
}

const pctText = (v: number | null | undefined, digits = 1): string => (v == null ? "—" : `${formatNum(v * 100, digits)}%`);

// 表示する状態の名前（screen.py の「買いシグナル」は、このアプリでは「条件一致（上抜け）」と書く）
function stateLabel(state: string): string {
  return state.replace("買いシグナル", "条件一致（上抜け）").replace(/^押し目到達(?!（)/, "押し目到達（上抜け待ち）");
}
function stateClass(state: string): string {
  if (state.startsWith("買いシグナル")) return "st-signal";
  if (state.startsWith("押し目到達")) return "st-wait";
  if (state.startsWith("見送り")) return "st-skip";
  return "";
}

// ルールの歯止め（損切り幅3%以上・リスクリワード1.5以上）を満たすか
function RuleCheck({ it }: { it: ScreenItem }) {
  if (it.risk == null || it.rr == null) return <span className="muted">—</span>;
  if (it.risk < 0.03) return <span className="muted">損切り幅3%未満</span>;
  if (it.rr < 1.5) return <span className="muted">RR 1.5未満</span>;
  return <b className="ok-mark">満たす</b>;
}

// 損切り・利確などの表（ウォッチリスト・全銘柄で共通）
function ScreenTable({ items, isAdded, onAdd }: { items: ScreenItem[]; isAdded?: (code: string) => boolean; onAdd?: (it: ScreenItem) => void }) {
  return (
    <div className="table-scroll">
      <table className="db-table screen-table">
        <thead><tr><th>銘柄</th><th>状態</th><th>終値</th><th>入る目安</th><th>損切り</th><th>利確</th><th>損切り幅</th><th>RR</th><th>歯止め</th>{onAdd && <th></th>}</tr></thead>
        <tbody>
          {items.map((it) => {
            const plan = it.entry != null;
            return (
              <tr key={it.code} className={stateClass(it.state)}>
                <td><span className="stock-code">{it.code}</span> {it.name}</td>
                <td>{stateLabel(it.state)}</td>
                <td className="num">{formatNum(it.close, 1)}</td>
                <td className="num">{plan ? formatNum(it.entry, 1) : "—"}</td>
                <td className="num down">{plan ? formatNum(it.stop, 1) : "—"}</td>
                <td className="num up">{plan ? formatNum(it.target, 1) : "—"}</td>
                <td className="num">{pctText(it.risk)}</td>
                <td className="num">{it.rr != null ? formatNum(it.rr, 2) : "—"}</td>
                <td><RuleCheck it={it} /></td>
                {onAdd && <td>{isAdded?.(it.code) ? <span className="muted small">登録済み</span> : <button className="link-btn" type="button" onClick={() => onAdd(it)}>＋ リストへ</button>}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// 相場（Stage 0）：TOPIX が200日線の上で、200日線が上向きか
function MarketNote({ result }: { result: ScreenResult }) {
  const m = result.market;
  if (!m) return null;
  const text = `TOPIX（${m.date}）${formatNum(m.close, 2)} ／ 200日線 ${formatNum(m.ma200, 2)}（${m.above ? "上" : "下"}・${m.rising ? "上向き" : "下向き"}）`;
  return m.ok
    ? <div className="notice">相場（Stage 0）：{text} → <b>合格</b></div>
    : <div className="notice notice-alert">相場（Stage 0）：{text} → <b>不合格</b>。ルールでは、この相場では新しく入らない（見送る）ことになっています。下の一覧は状態の整理として見てください。</div>;
}

export default function ScreenCard({ stocks, onAdd }: { stocks: Stock[]; onAdd: (code: string, name: string) => void }) {
  const [cache, setCache] = useState<ScreenCache>(() => loadJson<ScreenCache>(KEYS.screenCache, {}));
  const [tab, setTab] = useState<"watch" | "universe">("watch");
  const [message, setMessage] = useState(""); // 取れなかったときの理由
  const [universe, setUniverse] = useState<UniverseScreenApi | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null); // 全銘柄の判定が終わるまで、30秒ごとに様子を見る

  function update(fn: (c: ScreenCache) => ScreenCache) {
    setCache((old) => {
      const next = fn(old);
      saveJson(KEYS.screenCache, next);
      return next;
    });
  }

  // ウォッチリストの判定（銘柄の組み合わせが変わったら取り直す）
  const codes = stocks.map((s) => s.code).filter((c) => /^[0-9][0-9A-Z]{3}$/.test(c)).join(",");
  useEffect(() => {
    if (!codes) return;
    fetch(`/api/screen?codes=${encodeURIComponent(codes)}`)
      .then((res) => res.json())
      .then((result: Part<ScreenResult>) => {
        if (result.ok) update((c) => ({ ...c, watch: { savedAt: new Date().toISOString(), data: result.data } }));
        else setMessage(result.error);
      })
      .catch(() => {});
  }, [codes]);

  // 全銘柄の判定の様子を見る（start＝true なら始める）
  function loadUniverse(start: boolean) {
    fetch(`/api/screen/universe${start ? "?start=1" : ""}`)
      .then((res) => res.json())
      .then((result: Part<UniverseScreenApi>) => {
        if (!result.ok) return;
        setUniverse(result.data);
        const { data, savedAt } = result.data;
        if (data && savedAt) update((c) => ({ ...c, universe: { savedAt, data } }));
        // 動いている間だけ、30秒ごとに様子を見る（お天気・アラームの演習の setInterval）
        if (result.data.status === "running" && timer.current === null) timer.current = setInterval(() => loadUniverse(false), 30 * 1000);
        if (result.data.status !== "running" && timer.current !== null) {
          clearInterval(timer.current);
          timer.current = null;
        }
      })
      .catch(() => {});
  }
  // 部品が消えるときにタイマーを止める
  useEffect(() => () => {
    if (timer.current !== null) clearInterval(timer.current);
  }, []);

  function chooseTab(next: "watch" | "universe") {
    setTab(next);
    if (next === "universe" && !universe) loadUniverse(false);
  }

  const isAdded = (code: string) => stocks.some((s) => s.code === code);

  // ---------- ウォッチリストのタブ ----------
  function watchView() {
    const saved = cache.watch;
    if (!saved) return <p className="empty small">{message || "テクニカル条件の判定は、自分のパソコンで npm run dev を動かし、判定のプログラム（screen.py）があるときに表示します。"}</p>;
    const items = saved.data.items.filter((it) => isAdded(it.code));
    return (
      <>
        <MarketNote result={saved.data} />
        <ScreenTable items={items} />
        <p className="muted small">判定日 {items[0] && items[0].date ? items[0].date : "—"}・保存 {formatDate(saved.savedAt)}。押し目到達の「入る目安」は、今日のライン値で上抜けた場合です。</p>
      </>
    );
  }

  // ---------- 全銘柄のタブ ----------
  function universeView() {
    const st = universe;
    const saved = cache.universe;
    const head = st && st.status === "running"
      ? <p className="live-loading muted">全銘柄を判定しています（{formatDate(st.startedAt || "")} に開始。約8分かかります。終わると自動で表示します）…</p>
      : st && st.status === "error" ? <p className="empty small">{st.error || "判定できませんでした"}</p> : null;
    const button = st && st.status !== "running"
      ? <button className="btn btn-ghost" type="button" onClick={() => loadUniverse(true)}>{saved ? "今日の分で調べ直す" : "全銘柄を調べる"}（約8分）</button>
      : null;
    if (!saved) {
      if (!st) return <p className="empty small">全銘柄の判定は、自分のパソコンで npm run dev を動かしているときに使えます。</p>;
      return <>{head}<p className="muted small">売買代金1億円以上（直近20営業日の平均）の銘柄を、ルールどおりに判定します。</p>{button}</>;
    }
    // 上抜け（条件一致）を先に、次に押し目到達。それぞれリスクリワードの大きい順
    const rank = (it: ScreenItem) => (it.state.startsWith("買いシグナル") ? 0 : 1);
    const items = [...saved.data.items].sort((a, b) => rank(a) - rank(b) || (b.rr ?? -99) - (a.rr ?? -99));
    const signals = items.filter((it) => it.state.startsWith("買いシグナル")).length;
    return (
      <>
        {head}
        <MarketNote result={saved.data} />
        <p className="small">{formatNum(saved.data.scanned)} 銘柄を判定 → <b>条件一致（上抜け）{signals} 銘柄</b>・押し目到達 {items.length - signals} 銘柄（{formatDate(saved.savedAt)} 時点）</p>
        <ScreenTable items={items} isAdded={isAdded} onAdd={(it) => onAdd(it.code, it.name)} />
        {button}
      </>
    );
  }

  return (
    <section className="card card-screen glow">
      <div className="card-head">
        <h2>テクニカル条件（3段押し目）</h2>
        <div className="seg">
          <button type="button" className={tab === "watch" ? "on" : ""} onClick={() => chooseTab("watch")}>ウォッチリスト</button>
          <button type="button" className={tab === "universe" ? "on" : ""} onClick={() => chooseTab("universe")}>全銘柄</button>
        </div>
      </div>
      <p className="note">ルール：月足で上昇の銘柄を選び（月足3条件）→ 高値から15%以上下げて200日線の近くで止まるのを待ち（押し目到達）→ 戻り高値を結ぶ線を終値で上抜けたら「条件一致」。
        損切り＝谷の安値、利確＝起点の高値。損切り幅3%未満・リスクリワード1.5未満は見送り。判定は screen.py（パラメータ固定）をそのまま使っています。</p>
      <div>{tab === "watch" ? watchView() : universeView()}</div>
      <div className="notice notice-caution">
        <b>過去の検証では、この条件で入っても成績はよくなっていません。</b>日本株（2017〜2026年）で、上抜けで入った場合の60営業日後は平均 +1.16% で、
        同じ月足条件の銘柄をランダムな日に買った場合（+1.88%）より低く、出口のルールどおりだとコスト後 −0.42% でした。大きな下落を避ける効果も確かめられていません。
        状態を整理する道具として使ってください。<b>特定銘柄の推奨ではありません。投資判断はご自身で。</b>
      </div>
    </section>
  );
}
