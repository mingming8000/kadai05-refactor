"use client";
// =========================================================
// 信用情報データベース（/api/db/…）を状態で持つフック（js-app の ts/db.ts の loadDb・renderDbStock・renderCalendar）
//   取れた値は、ほかの API の値と同じく別のキー（kabuDash_dbCache）に「前回の値」として保存する
//   データベースは自分のパソコンにあるので、.env.local の KABU_DB_DIR がないときは理由（dbMessage）を出す
// =========================================================
import { useEffect, useRef, useState } from "react";
import type {
  DbAlertsApi, DbCalendarItem, DbDerivativesApi, DbMarketApi, DbSectorShortApi, DbStockApi, MarginAlert, Part, Saved,
} from "@/lib/types";
import { KEYS, loadJson, saveJson } from "@/lib/storage";

export interface DbCache {
  alerts?: Saved<DbAlertsApi>;
  market?: Saved<DbMarketApi>;
  stocks: Record<string, Saved<DbStockApi>>;
  sectorShort?: Saved<DbSectorShortApi>;
  calendar?: Saved<DbCalendarItem[]>;
  derivatives?: Saved<DbDerivativesApi>;
}

const getJson = <T,>(url: string): Promise<Part<T>> => fetch(url).then((res) => res.json());
const saved = <T,>(data: T): Saved<T> => ({ savedAt: new Date().toISOString(), data });

export function useDb(codes: string[], selectedCode: string | null) {
  const [cache, setCache] = useState<DbCache>(() => loadJson<DbCache>(KEYS.dbCache, { stocks: {} }));
  const [message, setMessage] = useState(""); // 取れなかったときの理由（DB の場所が未設定など）
  const [stockDone, setStockDone] = useState<Record<string, boolean>>({});
  const requested = useRef(new Set<string>());

  // 一部だけ入れかえて、localStorage にも保存する
  function update(fn: (c: DbCache) => DbCache) {
    setCache((old) => {
      const next = fn(old);
      saveJson(KEYS.dbCache, next);
      return next;
    });
  }

  // はじめに：先物・オプション、日々公表銘柄（＋業種別の空売り比率）、市場の需給
  useEffect(() => {
    getJson<DbDerivativesApi>("/api/db/derivatives").then((r) => {
      if (r.ok && r.data.futures.length > 0) update((c) => ({ ...c, derivatives: saved(r.data) }));
    }).catch(() => {});
    getJson<DbAlertsApi>("/api/db/alerts").then((r) => {
      if (!r.ok) return setMessage(r.error);
      update((c) => ({ ...c, alerts: saved(r.data) }));
      // 業種別の空売り比率（33業種のカードの切りかえ）
      getJson<DbSectorShortApi>("/api/db/sector-short").then((s) => {
        if (s.ok && s.data.items.length > 0) update((c) => ({ ...c, sectorShort: saved(s.data) }));
      });
    }).catch(() => {});
    getJson<DbMarketApi>("/api/db/market").then((r) => {
      if (r.ok && r.data.margin.length > 0) update((c) => ({ ...c, market: saved(r.data) }));
      else if (!r.ok) setMessage(r.error);
    }).catch(() => {});
  }, []);

  // 銘柄ごとの売買内訳など（銘柄を選んだときに、まだなら取りに行く）
  useEffect(() => {
    const code = selectedCode;
    if (!code || requested.current.has(code)) return;
    requested.current.add(code);
    getJson<DbStockApi>(`/api/db/stock/${encodeURIComponent(code)}`)
      .then((r) => {
        if (r.ok && r.data.trades.length > 0) update((c) => ({ ...c, stocks: { ...c.stocks, [code]: saved(r.data) } }));
        else if (!r.ok) setMessage(r.error);
      })
      .catch(() => {})
      .finally(() => setStockDone((d) => ({ ...d, [code]: true })));
  }, [selectedCode]);

  // ウォッチリスト全体の決算・配当の予定（日々公表が取れたら＝DB があるときだけ。銘柄が変わったら取り直す）
  const codeKey = codes.join(",");
  const hasAlerts = !!cache.alerts;
  useEffect(() => {
    if (!hasAlerts || !codeKey) return;
    getJson<DbCalendarItem[]>(`/api/db/calendar?codes=${encodeURIComponent(codeKey)}`).then((r) => {
      if (r.ok) update((c) => ({ ...c, calendar: saved(r.data) }));
    }).catch(() => {});
  }, [hasAlerts, codeKey]);

  return {
    cache,
    message,
    stockLoading: (code: string) => !cache.stocks[code] && !stockDone[code],
    alertFor: (code: string): MarginAlert | undefined => cache.alerts?.data.items.find((a) => a.code === code),
  };
}
