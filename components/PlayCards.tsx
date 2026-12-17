"use client";
// =========================================================
// 演習で習ったことを使った3つのカード（js-app の ts/play.ts）
//   ・用語クイズ      … じゃんけん：ボタンで選ぶ → Math.random で出題 → if / else で判定 → 結果を表示
//   ・チェックおみくじ … おみくじ：Math.floor(Math.random() * 配列の長さ) で1つ選ぶ
//   ・相場ノート      … メモ帳：setItem / getItem / removeItem
// 問題とおみくじの中身は JSON ファイル（サーバーで読んで渡す）、成績や引いた結果は localStorage
// js-app の $("#quizResult").html(view) などは、「いまの問題」「選んだ答え」を状態で持って出し分ける形にする
// =========================================================
import { useEffect, useRef, useState } from "react";
import type { OmikujiItem, OmikujiSaved, QuizQuestion, QuizResults } from "@/lib/types";
import { KEY_LABELS, KEYS, loadJson, saveJson, todayKey } from "@/lib/storage";
import { formatDate } from "@/lib/format";

// ---------- ⑧ 用語クイズ ----------
export function QuizCard({ questions }: { questions: QuizQuestion[] }) {
  const [index, setIndex] = useState(-1); // いま出している問題の番号（まだなら -1）
  const [choice, setChoice] = useState<number | null>(null); // 選んだ答え（まだなら null）
  const [results, setResults] = useState<QuizResults>(() => loadJson(KEYS.quiz, {})); // { "2026-12-09": { correct: 3, total: 4 }, ... }
  const q = index >= 0 ? questions[index] : null;
  const today = results[todayKey()];
  const dates = Object.keys(results).sort().reverse().slice(0, 7); // 新しい順に7日分

  // 問題を出す（じゃんけんの「コンピューターの手」を決めるのと同じ）
  function next() {
    if (questions.length === 0) return;
    setIndex(Math.floor(Math.random() * questions.length));
    setChoice(null);
  }

  // 答えを選ぶ → 判定して、今日の成績を数えて保存
  function answer(i: number) {
    if (!q || choice !== null) return; // 1問に1回だけ答えられる
    setChoice(i);
    const key = todayKey();
    const r = results[key] || { correct: 0, total: 0 };
    const next = { ...results, [key]: { correct: r.correct + (i === q.answer ? 1 : 0), total: r.total + 1 } };
    setResults(next);
    saveJson(KEYS.quiz, next);
  }

  return (
    <section className="card card-quiz glow">
      <div className="card-head">
        <h2>用語クイズ</h2>
        <span className="muted">{today ? `今日 ${today.correct} / ${today.total} 問正解` : "今日はまだ解いていません"}</span>
      </div>
      <p className="quiz-q">{q ? q.q : "ボタンを押すと、PER・ROE などの3択問題が出ます。"}</p>
      <div className="quiz-choices">
        {q && q.choices.map((c, i) => (
          <button key={i} type="button" disabled={choice !== null}
            className={`btn btn-ghost ${choice === i ? (i === q.answer ? "is-correct" : "is-wrong") : ""}`}
            onClick={() => answer(i)}>{c}</button>
        ))}
      </div>
      {/* 判定（じゃんけんの勝ち負けの判定と同じ if / else を、出し分けで書く） */}
      {q && choice !== null && (
        <p className="quiz-result fade-in">
          {choice === q.answer
            ? <><b className="up">⭕ 正解！</b> {q.explain}</>
            : <><b className="down">❌ ざんねん。</b> 答えは「{q.choices[q.answer]}」。{q.explain}</>}
        </p>
      )}
      <button className="btn btn-primary" type="button" disabled={questions.length === 0} onClick={next}>{q ? "次の問題" : "問題を出す"}</button>
      <h3 className="links-title">日ごとの成績</h3>
      <ul className="quiz-history">
        {dates.map((d) => (
          <li key={d}><time>{d}</time><span>{results[d].correct} / {results[d].total} 問</span><b>正答率 {Math.round((results[d].correct / results[d].total) * 100)}%</b></li>
        ))}
        {dates.length === 0 && <li className="empty small">解いた日の成績がここに並びます（localStorage の <code>{KEYS.quiz}</code>）。</li>}
      </ul>
      <p className="note">問題は <code>public/data/quiz.json</code>（JSON ファイル）、成績は localStorage に保存しています。</p>
    </section>
  );
}

// ---------- ⑨ 今日のチェックおみくじ ----------
export function OmikujiCard({ items, stockName }: { items: OmikujiItem[]; stockName: string | null }) {
  const [saved, setSaved] = useState<OmikujiSaved | null>(() => loadJson<OmikujiSaved | null>(KEYS.omikuji, null));
  // 今日もう引いていれば、その結果を出す（1日1回）
  const item = saved && saved.date === todayKey() ? items[saved.index] : undefined;

  function draw() {
    if (items.length === 0) return;
    const next = { date: todayKey(), index: Math.floor(Math.random() * items.length) }; // 0 〜 (長さ-1) のどれか
    setSaved(next);
    saveJson(KEYS.omikuji, next);
  }

  return (
    <section className="card card-omikuji glow">
      <div className="card-head"><h2>今日のチェックおみくじ</h2></div>
      <div className="omikuji">
        {item ? (
          <div className="fade-in">
            <p className="omikuji-luck">{item.luck}</p>
            <p className="omikuji-title">{item.title}</p>
            <p>{item.text.replace(/\{name\}/g, stockName || "気になる銘柄")}</p>
          </div>
        ) : <p className="empty small">1日1回、今日見てみるとよいポイントが出ます。</p>}
      </div>
      <button className="btn btn-primary" type="button" disabled={!!item || items.length === 0} onClick={draw}>
        {item ? "今日はもう引きました（また明日）" : "おみくじを引く"}
      </button>
      <p className="note">中身は <code>public/data/omikuji.json</code>、引いた日と結果は localStorage。売買をすすめるものではありません。</p>
    </section>
  );
}

// ---------- ⑩ 相場ノート（メモ帳の講義と同じ形） ----------
export function NoteCard() {
  // メモ帳の講義と同じ：保存してあれば、テキストエリアに戻す（getItem）
  const [text, setText] = useState(() => localStorage.getItem(KEYS.note) || "");
  const [message, setMessage] = useState("");
  const [, setTick] = useState(0); // 保存したら「保存しているデータ」の一覧を描き直すため
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // 少しのあいだだけ出す一言（js-app の fadeIn(200).delay(1500).fadeOut(600)）
  function show(msg: string) {
    setMessage(msg);
    setTick((t) => t + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 2000);
  }

  function save() {
    localStorage.setItem(KEYS.note, text);
    show(`保存しました（${formatDate(new Date().toISOString())}）`);
  }
  function clear() {
    if (!confirm("相場ノートを消しますか？")) return;
    localStorage.removeItem(KEYS.note);
    setText("");
    show("消しました");
  }
  // このアプリの保存データを全部消す（ほかのサイトのデータは消さない）
  function clearAll() {
    if (!confirm("このアプリが localStorage に保存したデータ（ウォッチリスト・メモ・成績・前回の API の値など）を全部消します。よろしいですか？")) return;
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    location.reload();
  }

  return (
    <section className="card card-note glow">
      <div className="card-head">
        <h2>相場ノート</h2>
        {message && <span className="muted fade-in">{message}</span>}
      </div>
      <textarea rows={6} placeholder="今日の相場で気づいたこと、調べたいことなど" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="form-actions">
        <button className="btn btn-ghost" type="button" onClick={clear}>クリア</button>
        <button className="btn btn-primary" type="button" onClick={save}>保存</button>
      </div>
      <h3 className="links-title">保存しているデータ（localStorage）</h3>
      <ul className="storage-list">
        {Object.values(KEYS).map((key) => {
          const saved = localStorage.getItem(key);
          return <li key={key}><code>{key}</code><span>{KEY_LABELS[key]}</span><span className="muted">{saved ? `${saved.length.toLocaleString()} 文字` : "なし"}</span></li>;
        })}
      </ul>
      <button className="link-btn danger" type="button" onClick={clearAll}>このアプリの保存データを全部消す</button>
    </section>
  );
}
