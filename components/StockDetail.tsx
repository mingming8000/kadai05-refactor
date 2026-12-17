"use client";
// ② 選んだ銘柄の詳細カード（js-app の renderDetail・valueMetrics・marginBar・コメントとニュースメモ）
//   js-app は $("#detail").html(`…`) で丸ごと作り直し、ボタンは $("#detail").on("click", ".js-fav", …) で拾っていた
//   ここでは、ボタンに onClick を直接つけ、入力欄の文字は useState で持つ
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { AppData, Stock, StockApi } from "@/lib/types";
import {
  calcEquityRatio, calcMarginRatio, calcMarketCap, calcOpMargin, calcPayout, calcPbr, calcPer, calcRoe, calcYield,
  dayChange, formatDate, formatNum, formatOku, isPositive,
} from "@/lib/format";
import { liveBars, sourceOf } from "@/lib/live";

// 値の出どころを小さなバッジで出す（自動＝API／手入力＝localStorage／サンプル＝data/app.json）
function SrcBadge({ src }: { src: ReturnType<typeof sourceOf> }) {
  if (src === "auto") return <span className="src src-auto" title="API（J-Quants）から">自動</span>;
  if (src === "sample") return <span className="src src-sample" title="data/app.json のサンプル">サンプル</span>;
  if (src === "manual") return <span className="src src-manual" title="自分で入力（localStorage）">手入力</span>;
  return null;
}

export default function StockDetail({ s, v, live, app, flashId, onFav, onEdit, onDelete, onAddComment, onEditComment, onDeleteComment, onAddNews, onDeleteNews, livePanel, dbPanel }: {
  s: Stock | undefined; // 自分の入力
  v: Stock | undefined; // 自分の入力に API の値を重ねた、表示用の銘柄（保存はしない）
  live: StockApi | null;
  app: AppData;
  flashId: number | null; // 「最近のコメント」から来たときに光らせるコメント
  onFav: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddComment: (text: string) => void;
  onEditComment: (id: number) => void;
  onDeleteComment: (id: number) => void;
  onAddNews: (title: string, url: string) => void;
  onDeleteNews: (id: number) => void;
  livePanel: ReactNode; // 株価チャート・業績・信用残・適時開示（LivePanel）
  dbPanel: ReactNode; // 信用の売買内訳など（DbStockPanel）
}) {
  const [comment, setComment] = useState("");
  const [newsTitle, setNewsTitle] = useState("");
  const [newsUrl, setNewsUrl] = useState("");

  // 「最近のコメント」から来たら、そのコメントまでスクロールする（画面に出たあとなので useEffect）
  useEffect(() => {
    if (flashId == null) return;
    document.getElementById(`comment-${flashId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [flashId]);

  if (!s || !v) {
    return (
      <section id="detail" className="card card-detail glow">
        <p className="empty">左のリストから銘柄を選ぶか、「＋ 銘柄を追加」で登録してください。</p>
      </section>
    );
  }

  const per = calcPer(v);
  const pbr = calcPbr(v);
  const ratio = calcMarginRatio(v);
  const bars = liveBars(live);
  const isAuto = bars.length > 0; // 自動で取れたデータがあるか
  const change = dayChange(bars);
  const src = (field: keyof Stock) => sourceOf(s, live, field);

  function submitComment(e: FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    onAddComment(comment.trim());
    setComment("");
  }

  function submitNews(e: FormEvent) {
    e.preventDefault();
    if (!/^https?:\/\//.test(newsUrl.trim())) {
      alert("URL は http:// か https:// で始めてください。");
      return;
    }
    onAddNews(newsTitle.trim(), newsUrl.trim());
    setNewsTitle("");
    setNewsUrl("");
  }

  const comments = [...s.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // 新しい順
  const news = [...s.news].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pct = (n: number | null) => (n === null ? "—" : <>{formatNum(n, 1)}<small>%</small></>);
  const empty = "「数値を更新」から入力";
  const divLabel = src("dividend") === "auto" ? (v.dividendForecast ? "（会社予想）" : "（実績）") : "";
  const buyPct = isPositive(v.marginBuy) && isPositive(v.marginSell) ? (v.marginBuy / (v.marginBuy + v.marginSell)) * 100 : null;

  return (
    <section id="detail" className="card card-detail glow">
      <div className="detail-head">
        <div>
          <p className="detail-sub">
            <span className="chip">{s.code}</span>{" "}
            <span className="chip chip-sector">{s.sector33 || "業種未設定"}</span>{" "}
            {s.market && <><span className="chip">{s.market}</span>{" "}</>}
            {s.scale && <><span className="chip">{s.scale}</span>{" "}</>}
            {isAuto && <span className="chip chip-auto">自動取得 J-Quants</span>}
            {!isAuto && v.price == null && <span className="chip chip-sample">「数値を更新」から株価などを入力</span>}
            {!isAuto && s.sample && <span className="chip chip-sample">サンプル値</span>}
          </p>
          <h2 className="detail-name">{s.name}</h2>
        </div>
        <div className="detail-buttons">
          <button className={`icon-btn ${s.favorite ? "on" : ""}`} type="button" title="お気に入り" onClick={onFav}>★</button>
          <button className="btn btn-ghost" type="button" onClick={onEdit}>数値を更新</button>
          <button className="btn btn-ghost danger" type="button" onClick={onDelete}>削除</button>
        </div>
      </div>

      <div className="metrics">
        <div className="metric metric-price">
          <span className="metric-label">株価<SrcBadge src={src("price")} /></span>
          <span className="metric-value">{formatNum(v.price)}<small>円</small></span>
          {change && (
            <span className={`metric-foot ${change.diff > 0 ? "up" : change.diff < 0 ? "down" : ""}`}>
              前日比 {change.diff >= 0 ? "+" : ""}{formatNum(change.diff, 1)}円（{change.pct >= 0 ? "+" : ""}{formatNum(change.pct, 2)}%）
            </span>
          )}
        </div>
        <div className="metric">
          <span className="metric-label">PER<small>株価÷EPS</small><SrcBadge src={src("eps")} /></span>
          <span className="metric-value">{formatNum(per, 1)}<small>倍</small></span>
          <span className="metric-foot">EPS {formatNum(v.eps, 1)}円{src("eps") === "auto" ? "（会社予想）" : ""}</span>
        </div>
        <div className="metric">
          <span className="metric-label">PBR<small>株価÷BPS</small><SrcBadge src={src("bps")} /></span>
          <span className="metric-value">{formatNum(pbr, 2)}<small>倍</small></span>
          <span className="metric-foot">BPS {formatNum(v.bps)}円</span>
        </div>
        <div className="metric">
          <span className="metric-label">信用倍率<small>買い残÷売り残</small><SrcBadge src={src("marginBuy")} /></span>
          <span className="metric-value">{formatNum(ratio, 2)}<small>倍</small></span>
          <span className="metric-foot">買 {formatNum(v.marginBuy)} ／ 売 {formatNum(v.marginSell)}</span>
        </div>
      </div>

      {buyPct !== null && (
        <div className="margin-bar" title="信用買い残と売り残の割合">
          <span className="buy" style={{ width: `${buyPct.toFixed(1)}%` }}>買い残 {buyPct.toFixed(0)}%</span>
          <span className="sell" style={{ width: `${(100 - buyPct).toFixed(1)}%` }}>売り残 {(100 - buyPct).toFixed(0)}%</span>
        </div>
      )}

      <h3 className="metrics-title">企業価値と収益力</h3>
      <div className="metrics metrics-sub">
        <div className="metric">
          <span className="metric-label">時価総額<small>株価×株数</small><SrcBadge src={src("shares")} /></span>
          <span className="metric-value">{formatOku(calcMarketCap(v))}</span>
          <span className="metric-foot">{isPositive(v.shares) ? `株数 ${formatNum(v.shares / 1e8, 2)}億株（自己株を除く）` : empty}</span>
        </div>
        <div className="metric">
          <span className="metric-label">配当利回り<small>配当÷株価</small><SrcBadge src={src("dividend")} /></span>
          <span className="metric-value">{pct(calcYield(v))}</span>
          <span className="metric-foot">{v.dividend != null ? `年間配当 ${formatNum(v.dividend, 1)}円${divLabel}・配当性向 ${formatNum(calcPayout(v), 0)}%` : empty}</span>
        </div>
        <div className="metric">
          <span className="metric-label">ROE<small>EPS÷BPS</small><SrcBadge src={src("bps")} /></span>
          <span className="metric-value">{pct(calcRoe(v))}</span>
          <span className="metric-foot">自己資本で稼ぐ力（PBR÷PER と同じ値）</span>
        </div>
        <div className="metric">
          <span className="metric-label">営業利益率<small>営業利益÷売上高</small><SrcBadge src={src("sales")} /></span>
          <span className="metric-value">{pct(calcOpMargin(v))}</span>
          <span className="metric-foot">{isPositive(v.sales) ? `売上高 ${formatOku(v.sales)}・営業利益 ${formatOku(v.op)}` : empty}</span>
        </div>
        <div className="metric">
          <span className="metric-label">自己資本比率<small>自己資本÷総資産</small><SrcBadge src={src("assets")} /></span>
          <span className="metric-value">{pct(calcEquityRatio(v))}</span>
          <span className="metric-foot">{isPositive(v.assets) ? `自己資本 ${formatOku(v.equity)}・総資産 ${formatOku(v.assets)}` : empty}</span>
        </div>
      </div>

      <p className="updated muted">
        {isAuto ? "株価の日付" : "数値の更新"}：{v.updatedAt ? (isAuto ? formatDate(v.updatedAt).slice(0, 10) : formatDate(v.updatedAt)) : "—"}
        <span className="src-legend">出どころ：<span className="src src-auto">自動</span>API／<span className="src src-manual">手入力</span>localStorage／<span className="src src-sample">サンプル</span>data/app.json</span>
      </p>

      <div className="live">{livePanel}</div>
      <div className="live">{dbPanel}</div>

      <h3 className="links-title">もっと詳しく見る（外部サイト）</h3>
      <div className="links">
        {app.links.map((l) => (
          <a key={l.name} className="ext-link" href={l.url.replace("{code}", encodeURIComponent(s.code))} target="_blank" rel="noopener">{l.name} ↗</a>
        ))}
      </div>

      <div className="detail-cols">
        <div className="col">
          <h3>自分のメモ（コメント）</h3>
          <form className="comment-form" onSubmit={submitComment}>
            <textarea rows={3} placeholder="例：決算後の信用買い残の増え方を確認する" required value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="btn btn-primary" type="submit">コメントする</button>
          </form>
          <ul className="comments">
            {comments.map((c) => (
              <li key={c.id} className={`comment ${c.id === flashId ? "flash" : ""}`} id={`comment-${c.id}`}>
                <div className="comment-meta">
                  <time dateTime={c.createdAt}>{formatDate(c.createdAt)}</time>
                  {c.updatedAt && <span className="edited">（{formatDate(c.updatedAt)} 編集）</span>}
                  <span className="comment-actions">
                    <button className="link-btn" type="button" onClick={() => onEditComment(c.id)}>編集</button>
                    <button className="link-btn danger" type="button" onClick={() => onDeleteComment(c.id)}>削除</button>
                  </span>
                </div>
                <p className="comment-text">{c.text}</p>
              </li>
            ))}
            {comments.length === 0 && <li className="empty small">まだコメントはありません。気づいたことを残しておきましょう。</li>}
          </ul>
        </div>
        <div className="col">
          <h3>ニュースメモ</h3>
          <form className="news-form" onSubmit={submitNews}>
            <input placeholder="記事の見出し" required value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} />
            <input type="url" placeholder="https://…" required value={newsUrl} onChange={(e) => setNewsUrl(e.target.value)} />
            <button className="btn btn-ghost" type="submit">追加</button>
          </form>
          <ul className="news-list">
            {news.map((n) => (
              <li key={n.id} className="news">
                <a href={n.url} target="_blank" rel="noopener">{n.title}</a>
                <span className="muted">{formatDate(n.createdAt)}</span>
                <button className="link-btn danger" type="button" aria-label="削除" onClick={() => onDeleteNews(n.id)}>×</button>
              </li>
            ))}
            {news.length === 0 && <li className="empty small">記事の見出しと URL を貼って残せます。</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}
