"""3段押し目の判定（screen.py）を、ダッシュボード用に JSON で出す。server.ts から呼ばれる。

判定のルールは screen.py（月足で選び・週足で待ち・日足で入る）の judge() をそのまま使う。ここでは条件を変えない。
使い方:
  python -I screen_json.py <screen.py のあるフォルダ> --codes 7203 6758   … 指定した銘柄の状態
  python -I screen_json.py <screen.py のあるフォルダ> --universe         … 売買代金1億円以上の全銘柄から「買いシグナル」「押し目到達」だけ
"""
import contextlib, json, math, os, sqlite3, sys
from datetime import date, timedelta

screen_dir = sys.argv[1]
sys.path.insert(0, screen_dir)
import screen  # noqa: E402

args = sys.argv[2:]


def num(v):
    try:
        v = float(v)
        return None if math.isnan(v) else v
    except (TypeError, ValueError):
        return None


def universe_codes():
    """直近20営業日の平均売買代金が1億円以上の銘柄（screen.py の検証と同じ目安）"""
    con = sqlite3.connect(f"file:{screen.BARS}?mode=ro", uri=True)
    since = (date.today() - timedelta(days=35)).isoformat()
    rows = con.execute("select code from bars where date >= ? group by code having avg(va) >= 1e8", (since,)).fetchall()
    return [c[:-1] if len(c) == 5 and c.endswith("0") else c for (c,) in rows]


def main():
    wide = "--universe" in args
    codes = universe_codes() if wide else args[args.index("--codes") + 1:]
    # 相場（Stage 0）。日本株は TOPIX だけ使うので、S&P500（ネットから取る）は読まない
    screen.load_yf = lambda t: (_ for _ in ()).throw(RuntimeError("skip"))
    with contextlib.redirect_stdout(sys.stderr):
        mk = screen.market().get("TOPIX")
    items = []
    for code in codes:
        if not screen.is_jp(code):
            continue
        try:
            df, name = screen.load_jp(code)
            if len(df) < 300:
                if not wide:
                    items.append(dict(code=code, name=name, state="データ不足"))
                continue
            r = screen.judge(df)
        except Exception as e:  # 1銘柄の失敗で全体を止めない
            if not wide:
                items.append(dict(code=code, name=code, state=f"取得失敗（{e}）"))
            continue
        if wide and not (r["state"].startswith("買いシグナル") or r["state"].startswith("押し目到達")):
            continue
        # 押し目到達は「今日のライン値で上抜けた場合」、買いシグナルは「終値で買った場合」の損切り幅・リスクリワード
        entry = r["close"] if r["state"].startswith("買い") else num(r.get("line"))
        risk = rr = None
        if entry and entry > r["trough"]:
            risk = (entry - r["trough"]) / entry
            rr = (r["peak"] - entry) / (entry - r["trough"])
        items.append(dict(
            code=code, name=name, state=r["state"], date=r["date"], close=num(r["close"]), monthlyOk=r["mon_ok"],
            drawdown=num(r.get("dd", r["dd_now"])), troughVsMa=num(r["trough_vs_ma"]), line=num(r.get("line")),
            entry=num(entry), stop=num(r["trough"]), target=num(r["peak"]), risk=num(risk), rr=num(rr),
        ))
    out = dict(
        market=dict(date=mk["date"], close=mk["close"], ma200=mk["ma200"], above=mk["above"], rising=mk["rising"], ok=mk["ok"]) if mk else None,
        scanned=len(codes), items=items,
    )
    # python -I では PYTHONIOENCODING が効かないので、UTF-8 のバイト列で書き出す
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8"))


main()
