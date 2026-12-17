"use client";
// =========================================================
// 市場のデータ（js-app の ts/live.ts の後半：loadMarket・startNikkei）
//   ・/api/market … TOPIX などの指数と 33業種の騰落。まず保存しておいた前回の値を出し、取れたら入れかえる
//   ・/api/nikkei … 日経平均。取引時間中は1分ごとに取り直す（setInterval。部品が消えたら clearInterval）
// =========================================================
import { useEffect, useState } from "react";
import type { MarketApi, NikkeiData, Part, Saved } from "@/lib/types";
import { KEYS, loadJson, saveJson } from "@/lib/storage";

// 東証の取引時間中か（平日 9:00〜15:30。祝日は考えない）
function isMarketOpen(): boolean {
  const now = new Date();
  const day = now.getDay(); // 0＝日曜、6＝土曜
  const minutes = now.getHours() * 60 + now.getMinutes();
  return day >= 1 && day <= 5 && minutes >= 9 * 60 && minutes <= 15 * 60 + 30;
}

export function useMarket() {
  // 最初は保存しておいた前回の値（なければ null）
  const [market, setMarket] = useState<MarketApi | null>(() => loadJson<Saved<MarketApi> | null>(KEYS.marketCache, null)?.data ?? null);
  const [marketSavedAt, setMarketSavedAt] = useState<string | null>(() => loadJson<Saved<MarketApi> | null>(KEYS.marketCache, null)?.savedAt ?? null);
  const [nikkei, setNikkei] = useState<NikkeiData | null>(() => loadJson<Saved<NikkeiData> | null>(KEYS.nikkeiCache, null)?.data ?? null);
  const [nikkeiSavedAt, setNikkeiSavedAt] = useState<string | null>(() => loadJson<Saved<NikkeiData> | null>(KEYS.nikkeiCache, null)?.savedAt ?? null);

  // 指数・33業種（はじめに1回）
  useEffect(() => {
    fetch("/api/market")
      .then((res) => res.json())
      .then((data: MarketApi) => {
        if (data.indices && data.indices.length > 0) {
          setMarket(data);
          setMarketSavedAt(null);
          saveJson(KEYS.marketCache, { savedAt: new Date().toISOString(), data });
        } else {
          setMarket((old) => old ?? data); // 取れなかった（キー未設定など）。保存した値があればそのまま
        }
      })
      .catch(() => setMarket((old) => old ?? { offline: true }));
  }, []);

  // 日経平均（はじめに1回取り、取引時間中は1分ごと。お天気・アラームの演習の setInterval）
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    function load() {
      fetch("/api/nikkei")
        .then((res) => res.json())
        .then((result: Part<NikkeiData>) => {
          if (!result.ok) return; // 取れなかったときは、今の表示（前回の値など）のまま
          setNikkei(result.data);
          setNikkeiSavedAt(null);
          saveJson(KEYS.nikkeiCache, { savedAt: new Date().toISOString(), data: result.data });
        })
        .catch(() => {
          // サーバーに届かないときは、1分ごとの取得をやめる
          if (timer !== null) clearInterval(timer);
          timer = null;
        });
    }
    load();
    timer = setInterval(() => {
      if (isMarketOpen()) load();
    }, 60 * 1000);
    return () => {
      if (timer !== null) clearInterval(timer); // 部品が消えるときに止める
    };
  }, []);

  return { market, marketSavedAt, nikkei, nikkeiSavedAt };
}
