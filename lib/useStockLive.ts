"use client";
// =========================================================
// 銘柄の自動取得（/api/stock/[code]）を状態で持つフック（js-app の ts/live.ts の renderLive・liveFor）
//   liveNow   … この画面を開いてから取れた値
//   liveSaved … 前回までに取れた値（localStorage の kabuDash_liveCache。サーバーを止めても出せる）
//   銘柄を選ぶたびに、まだ取っていなければ fetch する（1つの銘柄は1回だけ）
// =========================================================
import { useEffect, useRef, useState } from "react";
import type { Saved, Stock, StockApi } from "@/lib/types";
import { KEYS, loadJson, saveJson } from "@/lib/storage";
import { liveValues, partData } from "@/lib/live";

export type LiveState = "loading" | "fresh" | "offline";

export function useStockLive(selectedCode: string | null) {
  const [liveNow, setLiveNow] = useState<Record<string, StockApi>>({});
  const [liveSaved, setLiveSaved] = useState<Record<string, Saved<StockApi>>>(() => loadJson(KEYS.liveCache, {}));
  const [liveState, setLiveState] = useState<Record<string, LiveState>>({});
  const requested = useRef(new Set<string>()); // もう取りに行った銘柄（2回目からは取りに行かない）

  useEffect(() => {
    const code = selectedCode;
    if (!code || requested.current.has(code)) return;
    requested.current.add(code);
    fetch(`/api/stock/${encodeURIComponent(code)}`)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((result: StockApi) => {
        setLiveNow((now) => ({ ...now, [code]: result }));
        setLiveState((st) => ({ ...st, [code]: "fresh" }));
        // 株価が取れたときだけ保存する（キーの期限切れなどで空のときに、前回の値を消さない）
        if (partData(result.bars).length > 0) {
          setLiveSaved((saved) => {
            const next = { ...saved, [code]: { savedAt: new Date().toISOString(), data: result } };
            saveJson(KEYS.liveCache, next);
            return next;
          });
        }
      })
      .catch(() => setLiveState((st) => ({ ...st, [code]: "offline" })));
  }, [selectedCode]);

  // 表示に使う API の値（今回取れた値 → なければ保存しておいた値 → なければ null）
  function liveFor(code: string): StockApi | null {
    const now = liveNow[code];
    if (now && partData(now.bars).length > 0) return now;
    if (liveSaved[code]) return liveSaved[code].data;
    return now || null;
  }

  return {
    liveFor,
    // 取りに行っている途中か（まだ答えがなければ「取得中」）
    stateOf: (code: string): LiveState => liveState[code] ?? "loading",
    // 今、保存しておいた前回の値を表示しているか（そのときは保存した日時を返す）
    savedAtShown: (code: string): string | null => (liveSaved[code] && liveFor(code) !== liveNow[code] ? liveSaved[code].savedAt : null),
    // 表示用の銘柄：自分の入力に、API の値を上から重ねたもの（保存はしない）
    withLive: (s: Stock): Stock => ({ ...s, ...liveValues(liveFor(s.code)) }),
  };
}
