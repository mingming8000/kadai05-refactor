# 株ダッシュボード（Next.js 版）— kadai05-refactor

日本株のウォッチリスト・代表指数・株価チャート・業績・コメントを 1 画面にまとめたダッシュボードです。
jQuery＋TypeScript で作った JavaScript 版（課題 kadai04・06）を、講義で習った Next.js（App Router）に作り直し、Vercel で公開しました。

- デプロイ URL：（デプロイ後に記入）※ Basic 認証つき。ID・パスワードは提出時にお伝えします
- GitHub：https://github.com/mingming8000/kadai05-refactor

## 使った技術

- Next.js 16（App Router・Route Handler・Proxy）/ React 19 / TypeScript
- Chart.js 4（株価・PER のグラフ）
- J-Quants API（株価・業績・指数）、Yahoo!ファイナンス（日経平均）
- localStorage（ウォッチリスト・コメント・メモの保存）
- Vercel（Hobby プラン・GitHub 連携でデプロイ）

## 工夫した点

1. **API キーをブラウザに出さない**
   J-Quants のキーはサーバー側（`app/api/…/route.ts` → `lib/server/`）でだけ読みます。名前を `NEXT_PUBLIC_` で始めていないので、ブラウザに届く JS には入りません（ビルドした `.next/static` にキーの文字列がないことも確かめました）。
2. **公開サイトでも、見られる人を限定する（Basic 認証）**
   Vercel の無料プランではパスワード保護が使えないので、Next.js の `proxy.ts` で Basic 認証をかけました。画面だけでなく `/api/…` にもかかるので、知らない人が URL を叩いて自分のキーを使うこともできません。ID・パスワードは環境変数に置き、設定し忘れたときは全公開にならず「だれも入れない」側に倒しています。
3. **jQuery の DOM 書き換えを React の状態に置き換えた**
   `$("#detail").html(…)` で画面を作り直していた所を、`useState` の状態と部品（カード 1 枚＝部品 1 つ）にしました。対応は下の「JavaScript 版との対応表」にまとめています。
4. **使えない環境でも止まらない**
   信用情報データベース（SQLite）や python は自分のパソコンにしかありません。Vercel では設定が空になるので、そのカードは理由を出して表示しないだけにし、ほかのカードは動くようにしました。

## Vercel で動くもの・動かないもの

| 動く | 出ない（自分のパソコンでだけ動く） |
|---|---|
| 代表指数（日経平均・TOPIX など）、ウォッチリスト、銘柄の詳細（株価チャート・業績）、コメント、PER の比較、33 業種の騰落、用語クイズ、おみくじ、相場ノート | 市場の需給、決算・配当の予定、信用の売買内訳・空売り、先物、テクニカル条件（SQLite と python を使うため） |

- ウォッチリストやコメントはブラウザの localStorage に保存されます。見る人ごとに別々で、ほかの人には見えません

## 環境変数

| 名前 | 中身 | 必須 |
|---|---|---|
| `JQUANTS_API_KEY` | J-Quants の API キー。空なら株価・業績・指数は手入力とサンプルで表示 | 任意 |
| `BASIC_AUTH_USER`・`BASIC_AUTH_PASSWORD` | Basic 認証の ID とパスワード。空だとだれも入れない（503） | 必須 |
| `KABU_DB_DIR`・`KABU_PYTHON`・`KABU_SCREEN_DIR` | 信用情報データベースと python の場所（自分のパソコン用。Vercel では空） | 任意 |

- 手元では `.env.local`（GitHub に上げない）、Vercel では Settings → Environment Variables に同じ名前で登録します
- Vercel では登録しただけでは反映されません。登録後に **Redeploy** が必要です

## 起動のしかた

1. 設定ファイルを作る（初回だけ）

   `.env.example` を `.env.local` という名前でコピーして、`=` のあとに値を書きます（`.env.local` は GitHub に上がりません）。

   | 項目 | 中身 | 空のとき |
   |---|---|---|
   | `JQUANTS_API_KEY` | J-Quants の API キー | 株価・業績・信用残・指数は自動取得せず、手入力とサンプルで表示 |
   | `KABU_DB_DIR` | 信用情報データベース（`margin_daily.db`・`jquants_daily.db`）のフォルダ | 市場の需給・決算と配当の予定・売買内訳・先物は出さない |
   | `KABU_PYTHON`・`KABU_SCREEN_DIR` | python の場所と、`screen.py` のフォルダ | テクニカル条件のカードは出さない |
   | `BASIC_AUTH_USER`・`BASIC_AUTH_PASSWORD` | Basic 認証の ID とパスワード | だれも入れない（必ず入れる） |

2. VS Code のターミナル（PowerShell）で

   ```powershell
   cd kadai05-refactor
   npm install
   npm run dev
   ```

3. ブラウザで http://localhost:3000 を開き、`.env.local` に書いた ID とパスワードを入れる

`.env.local` を書きかえたら、`npm run dev` を止めて（Ctrl + C）起動し直してください。

## API キーの置き場所

キーは `.env.local` に書き、**サーバー側だけ**で使います。

- `app/api/…/route.ts`（Route Handler）が `lib/server/` の関数を呼び、その中で `process.env.JQUANTS_API_KEY` を読む
- 画面（`"use client"` の部品）は `/api/stock/7203` のように自分のサーバーに fetch するだけ。キーはブラウザに届かない
- `NEXT_PUBLIC_` で始まる名前にすると画面にも埋め込まれてしまうので、付けない

## フォルダの中身

```
kadai05-refactor/
├─ proxy.ts              … Basic 認証（ページと /api の前で ID・パスワードを確かめる）
├─ app/
│  ├─ page.tsx            … トップページ（Server Component）。public/data/*.json をサーバーで読んで渡す
│  ├─ layout.tsx          … <html>・フォント
│  ├─ globals.css         … 見た目（js-app の css/style.css をそのまま）
│  └─ api/                … Route Handler（js-app の server.ts の /api と同じ URL）
├─ components/            … 画面の部品（"use client"）。カード1枚＝部品1つ
├─ lib/
│  ├─ types.ts            … データの形（js-app の ts/types.d.ts）
│  ├─ storage.ts          … localStorage のキーと読み書き（js-app の ts/storage.ts）
│  ├─ format.ts・live.ts・indices.ts … 計算と数字の形
│  ├─ useStockLive.ts・useMarket.ts・useDb.ts … API の値を状態で持つフック
│  └─ server/             … サーバーだけで動く処理（J-Quants・SQLite・python）
├─ public/data/           … 固定データの JSON（js-app の data/ と同じ）
├─ tools/screen_json.py   … テクニカル条件の判定（js-app の tools/ と同じ）
└─ types/node-sqlite.d.ts … node:sqlite の型（js-app の ts/node-sqlite.d.ts と同じ）
```

## JavaScript 版との対応表

### 画面（カード）

| 画面 | JavaScript 版（js-app） | Next.js 版（next-app） |
|---|---|---|
| ヘッダー・全体 | `index.html`・`ts/main.ts` の `renderAll()` | `components/Dashboard.tsx` |
| ⓪ 代表指数・指数の入力・指数のメモ | `ts/main.ts` の `renderIndices`・`autoIndexRecords`・`#indexDialog`・`#memoDialog` | `components/IndexCard.tsx`・`lib/indices.ts` |
| ① ウォッチリスト | `ts/main.ts` の `renderList` | `components/StockList.tsx` |
| ② 銘柄の詳細（指標・コメント・ニュースメモ） | `ts/main.ts` の `renderDetail`・`valueMetrics` | `components/StockDetail.tsx` |
| 　株価チャート・業績・信用残・適時開示 | `ts/live.ts` の `liveHtml`・`drawLiveCharts` | `components/LivePanel.tsx`・`lib/useStockLive.ts` |
| 　信用の売買内訳・空売り・予定・指標の推移 | `ts/db.ts` の `dbStockHtml` ほか | `components/DbStockPanel.tsx` |
| 銘柄を探して追加 | `ts/main.ts` の `openSearch`・`renderResults` | `components/SearchDialog.tsx` |
| 銘柄の登録フォーム | `ts/main.ts` の `openForm`・`#stockForm` | `components/StockFormDialog.tsx` |
| ④ 最近のコメント | `ts/main.ts` の `renderTimeline` | `components/Timeline.tsx` |
| ⑥ 33業種の騰落（空売り比率の切りかえ） | `ts/main.ts` の `loadHeatmap`・`ts/db.ts` の `renderShortHeatmap` | `components/Heatmap.tsx` |
| ⑦ PER の比較 | `ts/main.ts` の `renderChart` | `components/PerChart.tsx` |
| ⑦-2 市場の需給 | `ts/db.ts` の `renderSupply` | `components/SupplyCard.tsx` |
| ⑦-3 決算・配当の予定 | `ts/db.ts` の `renderCalendar` | `components/CalendarCard.tsx` |
| ⑦-4 テクニカル条件（3段押し目） | `ts/screen.ts` | `components/ScreenCard.tsx` |
| ⑧ 用語クイズ・⑨ おみくじ・⑩ 相場ノート | `ts/play.ts` | `components/PlayCards.tsx` |

### サーバー（API）

URL は JavaScript 版と同じです。

| URL | JavaScript 版（`server.ts`） | Next.js 版 |
|---|---|---|
| `/api/stock/7203` | `apiStock` | `app/api/stock/[code]/route.ts` → `lib/server/jquants.ts` |
| `/api/market` | `apiMarket` | `app/api/market/route.ts` → `lib/server/jquants.ts` |
| `/api/nikkei` | `getNikkei` | `app/api/nikkei/route.ts` → `lib/server/jquants.ts` |
| `/api/db/alerts`・`market`・`sector-short`・`derivatives` | `getDbAlerts` ほか | `app/api/db/…/route.ts` → `lib/server/db.ts` |
| `/api/db/stock/7203` | `getDbStock` | `app/api/db/stock/[code]/route.ts` → `lib/server/db.ts` |
| `/api/db/calendar?codes=…` | `getDbCalendar` | `app/api/db/calendar/route.ts` → `lib/server/db.ts` |
| `/api/screen?codes=…`・`/api/screen/universe` | `runScreen`・`universeScreen` | `app/api/screen/…/route.ts` → `lib/server/screen.ts` |
| 画面のファイルを配る | `server.ts` の後半 | Next.js がする（`public/` と `app/`） |

### 書き方の置きかえ

| JavaScript 版 | Next.js 版 |
|---|---|
| 変数（`let stocks`）を書き換えて `renderAll()` | `useState` の状態にして `setStocks(…)`。React が描き直す |
| `$("#detail").html(\`…\`)`・`textContent` | 部品の `return (<section>…</section>)`。状態で出し分ける |
| `$("#list").on("click", ".js-…", …)` | ボタンに `onClick={…}` を直接書く |
| `$("#fPrice").val()` | 入力欄の値を `useState` で持つ（`value` と `onChange`） |
| `$.getJSON("/api/…")` | `useEffect` の中で `fetch("/api/…")` |
| `$.getJSON("data/app.json")` | `app/page.tsx`（サーバー）で読んで props で渡す |
| `localStorage.getItem` | `useState(() => loadJson(…))` の最初の値。保存は `useEffect` |
| `dialog.showModal()` | `components/Dialog.tsx`（`open` の状態が変わったら `showModal` / `close`） |
| `new Chart($("#perChart")[0], …)` | `components/ChartCanvas.tsx`（`useRef` と `useEffect`。消えるときに `destroy`） |
| `setInterval`（日経平均・全銘柄の判定） | `useEffect` の中で始め、`return` で `clearInterval` |
| `escapeHtml(…)` | いらない（React が `{文字}` を自動で無害にする） |
| `.env`（`server.ts` が自分で読む） | `.env.local`（Next.js が自動で読む） |

## 気をつけること

- **localStorage は別々**：localStorage は「アドレス（オリジン）」ごとに分かれます。JavaScript 版（http://localhost:5600）で入れたウォッチリストは、Next.js 版（http://localhost:3000）には出ません。ウォッチリストは「サンプルを入れてみる」か「＋ 銘柄を追加」で入れ直してください
- ダッシュボードは最初から localStorage を読むので、サーバーでは先に作らず、ブラウザの中だけで作っています（`components/DashboardLoader.tsx` の `ssr: false`）
- 全銘柄の判定の結果は、JavaScript 版と同じファイル（OS の一時フォルダの `kabu-dashboard-screen.json`）を使います。どちらで調べた結果も両方に出ます
- 日経平均は Yahoo!ファイナンスの非公開の取得口を使っています。仕様が変わると取れなくなることがあります
- データの見方を整理するための個人用ツールです。売買の判断をすすめるものではありません
