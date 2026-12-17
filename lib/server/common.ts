// =========================================================
// サーバー側だけで使う、小さな道具（js-app の server.ts の頭の部分）
//   lib/server/ のファイルは Route Handler（app/api/…/route.ts）と Server Component からだけ読む
//   API キー（process.env.JQUANTS_API_KEY）はここから先でしか使わないので、ブラウザには出ない
// =========================================================
import type { Part } from "@/lib/types";

// J-Quants などから返ってくる1行（項目が多いので、中身は「何でも」として扱う）
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JqRow = Record<string, any>;

// 同じデータは10分間覚えておく（回数の上限にかかりにくくする）
//   開発中はファイルを直すたびにモジュールが読み直されるので、globalThis に置いて消えないようにする
const g = globalThis as unknown as { __kabuCache?: Map<string, { at: number; value: unknown }> };
const cache = (g.__kabuCache ??= new Map());

export async function cached<T>(key: string, task: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value as T;
  const value = await task();
  cache.set(key, { at: Date.now(), value });
  return value;
}

// 失敗してもほかのデータは返せるよう、1つずつ包む
export async function part<T>(task: () => Promise<T>): Promise<Part<T>> {
  try {
    return { ok: true, data: await task() };
  } catch (e) {
    return { ok: false, error: (e instanceof Error && e.message) || "取得できませんでした" };
  }
}

export const ymd = (d: Date): string => d.toISOString().slice(0, 10);
export const daysAgo = (n: number): string => ymd(new Date(Date.now() - n * 86400000));
export const num = (v: unknown): number | null => (v === "" || v === null || v === undefined ? null : Number(v));

// ?codes=7203,6758 を銘柄コードの配列にする（形の合うものだけ・上限つき）
export function parseCodes(text: string | null, pattern: RegExp, max: number): string[] {
  return (text || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => pattern.test(s))
    .slice(0, max);
}
