// =========================================================
// localStorage（このブラウザだけに残る、自分のデータ）の係（js-app の ts/storage.ts と同じ）
//
// このアプリのデータの置き場所は3つ。役割を分けている
//   ・JSON ファイル（public/data/*.json）… 読むだけ。だれが開いても同じ（銘柄一覧・サンプル・クイズの問題など）
//   ・localStorage（このファイル）       … 自分だけ。書いたり消したりする（ウォッチリスト・メモ・成績など）
//   ・API（app/api/…/route.ts）          … その時の最新の値（株価・業績・信用残・指数）
// localStorage はブラウザにしかないので、このファイルの関数は "use client" の部品の中（useState の初期値・useEffect・クリック）で呼ぶ
// キーは js-app と同じ。同じアドレス（localhost:3000）で開けば、データは共通…ではない
//   （localStorage はアドレス＝オリジンごとに別。js-app は localhost:5600、こちらは localhost:3000）
// =========================================================

// 使うキーの一覧（相場ノートの下の「保存しているデータ」にも、この一覧を表示する）
export const KEYS = {
  stocks: "kabuDash_stocks", // ウォッチリストと、自分で入れた数値・コメント・ニュースメモ
  selected: "kabuDash_selected", // 最後に選んだ銘柄コード
  indices: "kabuDash_indices", // 手入力した指数の記録
  indexNotes: "kabuDash_indexNotes", // 指数ごとのメモ
  liveCache: "kabuDash_liveCache", // API で取った銘柄のデータ（前回の値）
  marketCache: "kabuDash_marketCache", // API で取った指数・33業種（前回の値）
  nikkeiCache: "kabuDash_nikkeiCache", // API（Yahoo!ファイナンス）で取った日経平均（前回の値）
  screenCache: "kabuDash_screenCache", // API（テクニカル条件の判定）の結果（前回の値）
  dbCache: "kabuDash_dbCache", // API（信用情報データベース）で取った日々公表・売買内訳・需給（前回の値）
  quiz: "kabuDash_quiz", // 用語クイズの日ごとの成績
  omikuji: "kabuDash_omikuji", // 今日引いたおみくじ
  note: "kabuDash_note", // 相場ノート
};

// 画面に出す説明
export const KEY_LABELS: Record<string, string> = {
  [KEYS.stocks]: "ウォッチリスト・自分の入力・コメント",
  [KEYS.selected]: "最後に選んだ銘柄",
  [KEYS.indices]: "指数の記録（手入力）",
  [KEYS.indexNotes]: "指数ごとのメモ",
  [KEYS.liveCache]: "API の値（銘柄・前回分）",
  [KEYS.marketCache]: "API の値（指数・業種・前回分）",
  [KEYS.nikkeiCache]: "API の値（日経平均・前回分）",
  [KEYS.dbCache]: "API の値（信用情報DB・前回分）",
  [KEYS.screenCache]: "API の値（テクニカル条件・前回分）",
  [KEYS.quiz]: "用語クイズの成績",
  [KEYS.omikuji]: "今日のおみくじ",
  [KEYS.note]: "相場ノート",
};

// JSON の文字で保存してあるデータを読む（なければ・壊れていたら empty を返す）
export function loadJson<T>(key: string, empty: T): T {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : empty; // 文字 → 配列・オブジェクトに戻す
  } catch {
    return empty;
  }
}

// 配列・オブジェクトを JSON の文字にして保存する
export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`${key} を保存できませんでした（容量がいっぱいの可能性）`, e);
  }
}

// 今日の日付を「2026-12-09」の形で（日ごとの記録のキーに使う）
export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
