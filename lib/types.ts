// =========================================================
// データの「形」（型）をまとめたファイル（js-app の ts/types.d.ts と同じ中身）
//   画面（components/）とサーバー（lib/server/・app/api/）の両方で import して使う
// =========================================================

// ---------- 画面に保存するデータ（localStorage） ----------

// 銘柄ごとのコメント
export interface StockComment {
  id: number; // 書いた時刻のミリ秒
  text: string;
  createdAt: string; // ISO 形式の日時
  updatedAt: string | null; // 編集した日時（編集していなければ null）
}

// ニュースメモ
export interface NewsMemo {
  id: number;
  title: string;
  url: string;
  createdAt: string;
}

// ウォッチリストの銘柄1つ（数値は分からなければ null）
export interface Stock {
  code: string;
  name: string;
  sector33?: string;
  market?: string;
  scale?: string;
  price: number | null; // 株価（円）
  eps: number | null; // 1株利益（円）
  bps: number | null; // 1株純資産（円）
  marginBuy: number | null; // 信用買い残（株）
  marginSell: number | null; // 信用売り残（株）
  shares?: number | null; // 株数（自己株式を除く）
  dividend?: number | null; // 年間配当（1株・円）
  dividendForecast?: boolean; // 年間配当が会社予想なら true
  sales?: number | null; // 売上高（億円）
  op?: number | null; // 営業利益（億円）
  equity?: number | null; // 自己資本（億円）
  assets?: number | null; // 総資産（億円）
  favorite: boolean;
  sample: boolean;
  updatedAt: string | null;
  comments: StockComment[];
  news: NewsMemo[];
}

// 代表指数の記録1つ
export interface IndexRecord {
  name?: string;
  value: number;
  change: number | null; // 前日比
  updatedAt: string;
  sample?: boolean;
  auto?: boolean; // API から自動で取れたもの
  source?: string; // 取ってきた先（J-Quants・Yahoo!ファイナンス）
  realtime?: boolean; // 取引時間中に1分ごとに取り直すもの（日経平均）
  foot?: string; // カードの下に小さく出す説明（限月・SQ日など）
  history: { at: string; value: number }[];
}

// 代表指数の定義（名前・単位・確認用リンク）
export interface IndexDef {
  id: string;
  name: string;
  unit: string;
  digits: number;
  links: { name: string; url: string }[];
}

// 指数のメモ（コメントと同じ形）
export type IndexNote = StockComment;

// ---------- JSON ファイル（data/*.json）の形 ----------

// data/app.json：アプリの固定データ
export interface AppData {
  sectors33: string[];
  links: { name: string; url: string }[]; // url の {code} を銘柄コードに置き換える
  indices: IndexDef[];
  sampleStocks: Omit<Stock, "favorite" | "sample" | "updatedAt" | "comments" | "news">[];
  sampleIndices: Record<string, number[]>;
}

// data/quiz.json の1問
export interface QuizQuestion {
  q: string;
  choices: string[];
  answer: number; // 正しい選択肢の番号
  explain: string;
}

// data/omikuji.json の1つ
export interface OmikujiItem {
  luck: string;
  title: string;
  text: string; // {name} を銘柄名に置き換える
}

// ---------- localStorage に保存する、API 以外の記録 ----------

// 用語クイズの成績（日付 → 正解数と回答数）
export type QuizResults = Record<string, { correct: number; total: number }>;

// 今日引いたおみくじ
export interface OmikujiSaved {
  date: string;
  index: number;
}

// API の値を保存するときの形（いつ保存したか＋中身）
export interface Saved<T> {
  savedAt: string;
  data: T;
}

// ---------- server.ts の /api が返すデータ ----------

// 取れたら { ok: true, data }、取れなかったら { ok: false, error }
export type Part<T> = { ok: true; data: T } | { ok: false; error: string };

export interface Bar {
  date: string;
  close: number;
  adjClose: number; // 株式分割などを調整した終値
  volume: number;
}

export interface Fins {
  discDate: string;
  docType: string;
  eps: number | null;
  feps: number | null; // EPS（会社予想）
  bps: number | null;
  sales: number | null; // 円
  op: number | null; // 円
  fop: number | null; // 営業利益（会社予想・円）
  equity: number | null; // 円
  assets: number | null; // 円
  shares: number | null;
  dividend: number | null;
  dividendForecast: boolean;
}

export interface MarginRow {
  date: string;
  long: number; // 買い残
  short: number; // 売り残
}

export interface TdnetItem {
  date: string;
  title: string;
  url: string;
}

// /api/stock/7203 の答え
export interface StockApi {
  configured: boolean; // API キーが設定されているか
  bars: Part<Bar[]>;
  fins: Part<Fins | null>;
  margin: Part<MarginRow[]>;
  news: Part<TdnetItem[]>;
}

export interface IndexSeries {
  id: string;
  name: string;
  data: { date: string; close: number }[];
}

export interface SectorChange {
  code: string;
  name: string;
  change: number | null; // 前日比（%）
}

// /api/nikkei の答えの中身（Yahoo!ファイナンスから）
export interface NikkeiData {
  price: number; // 現在値
  prevClose: number; // 前の日の終値
  time: string; // 値の時刻
  history: { date: string; close: number }[]; // 日足（約3か月）
}

// ---------- 信用情報データベース（server.ts の /api/db/…） ----------

// 日々公表銘柄・規制の対象になった銘柄（申込日ごと）
export interface MarginAlert {
  code: string; // 4けた（DB は 5けた）
  appDate: string; // 申込日
  pubDate: string; // 公表日
  longOut: number; // 信用買い残（株）
  longChg: number | null; // 前日比
  shortOut: number; // 信用売り残（株）
  shortChg: number | null;
  reasons: string[]; // 公表の理由（日々公表・規制 など）
}

// 銘柄ごとの、信用の売買内訳（1日分・円）
export interface MarginTradeDay {
  date: string;
  newBuy: number; // 信用新規買い
  closeSell: number; // 信用返済売り
  newSell: number; // 信用新規売り
  closeBuy: number; // 信用返済買い
}

// 市場全体の信用残（全銘柄の合計・1日分）
export interface MarginTotalDay {
  date: string;
  longVal: number; // 買い残（円）
  shortVal: number; // 売り残（円）
  count: number; // 銘柄数
}

// 投資部門別の売買差額（1週分・億円。プラスは買い越し）
export interface InvestorWeek {
  stDate: string;
  enDate: string;
  pubDate: string;
  foreign: number; // 海外投資家
  individual: number; // 個人
  trustBank: number; // 信託銀行
  invTrust: number; // 投資信託
  prop: number; // 自己（証券会社）
}

// 空売り残高の報告（機関ごとの最新）
export interface ShortReport {
  name: string; // 空売りをしている機関
  fund: string; // ファンド名など
  ratio: number; // 発行済株式数に対する割合（%）
  prevRatio: number | null; // 前回の報告の割合（%）
  calcDate: string; // 計算した日
  discDate: string; // 公表日
}

// 決算発表予定・配当の日付
export interface StockEvents {
  earnings: { date: string; fq: string } | null; // 次の決算発表予定日（決算期：1Q・2Q・3Q・FY）
  dividends: { recDate: string; exDate: string; rate: string; status: string; term: string }[]; // 基準日が今日以降の配当
}

// 指標の推移（1日分）
export interface ValuationDay {
  date: string;
  per: number | null;
  fwdPer: number | null;
  pbr: number | null;
  roe: number | null; // %
  mktCap: number | null; // 億円
}

// 業種別の空売り比率
export interface SectorShort {
  name: string;
  ratio: number; // 空売り比率（%）
  prevRatio: number | null;
}

// 7. 先物・オプション（中心限月など）
export interface FutureInfo {
  name: string; // 日経225先物 など
  contract: string; // 限月（2027-03）
  sqDate: string; // SQ日
  date: string;
  close: number | null;
  prevClose: number | null;
  openInterest: number | null; // 建玉
  volume: number | null;
  history: { date: string; close: number }[];
}
export interface DbDerivativesApi {
  futures: FutureInfo[];
  option: { contract: string; sqDate: string; baseVol: number | null; date: string } | null; // 日経225オプションの基準ボラティリティ（いちばん近い限月）
}

// テクニカル条件（3段押し目。screen.py の判定をそのまま使う）
export interface ScreenItem {
  code: string;
  name: string;
  state: string; // 買いシグナル・押し目到達・監視中・対象外・見送り など
  date?: string;
  close?: number | null;
  monthlyOk?: boolean; // 月足3条件
  drawdown?: number | null; // 高値からの下落率（0.2 = 20%）
  troughVsMa?: number | null; // 谷と200日線の乖離
  line?: number | null; // 上抜けのライン値
  entry?: number | null; // 買いシグナルは終値、押し目到達はライン値
  stop?: number | null; // ルール上の損切り（谷の安値）
  target?: number | null; // ルール上の利確（起点高値）
  risk?: number | null; // 損切り幅（0.05 = 5%）
  rr?: number | null; // リスクリワード
}
export interface ScreenResult {
  market: { date: string; close: number; ma200: number; above: boolean; rising: boolean; ok: boolean } | null; // TOPIX（Stage 0）
  scanned: number;
  items: ScreenItem[];
}
// 全銘柄の判定は時間がかかるので、サーバーの中で動かしておき、終わったら取りに行く
export interface UniverseScreenApi {
  status: "idle" | "running" | "ready" | "error";
  startedAt?: string;
  savedAt?: string;
  error?: string;
  data?: ScreenResult;
}

export interface DbAlertsApi { appDate: string; items: MarginAlert[] }
export interface DbStockApi {
  trades: MarginTradeDay[];
  shorts?: ShortReport[];
  events?: StockEvents;
  valuation?: ValuationDay[];
}
export interface DbSectorShortApi { date: string; prevDate: string; items: SectorShort[] }
export interface DbCalendarItem { code: string; earnings: StockEvents["earnings"]; dividend: StockEvents["dividends"][number] | null }
export interface DbMarketApi { margin: MarginTotalDay[]; investors: InvestorWeek[] }

// /api/market の答え
export interface MarketApi {
  offline?: boolean;
  configured?: boolean;
  indices?: IndexSeries[];
  sectors?: Part<{ date: string; items: SectorChange[] }>;
}
