// =========================================================
// テクニカル条件（3段押し目）：screen.py の判定を呼ぶ（js-app の server.ts と同じ中身）
//   判定のルールは別に検証した screen.py（月足で選び・週足で待ち・日足で入る）をそのまま使う
//   .env.local の KABU_PYTHON（python の場所）と KABU_SCREEN_DIR（screen.py のフォルダ）を使う
//   /api/screen・/api/screen/universe の Route Handler から呼ぶ
// =========================================================
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import type { ScreenResult, UniverseScreenApi } from "@/lib/types";
import { cached, ymd } from "./common";

function runScreen(args: string[]): Promise<ScreenResult> {
  const python = process.env.KABU_PYTHON || "";
  const screenDir = process.env.KABU_SCREEN_DIR || "";
  if (!python || !screenDir) return Promise.reject(new Error("テクニカル条件の判定には、.env.local の KABU_PYTHON と KABU_SCREEN_DIR が必要です"));
  return new Promise((resolve, reject) => {
    // turbopackIgnore：python を呼ぶだけなので、ビルドがこのフォルダのファイルを全部集めに行かないようにする
    execFile(
      /*turbopackIgnore: true*/ python,
      ["-I", path.join(process.cwd(), "tools", "screen_json.py"), screenDir, ...args],
      { env: { ...process.env, PYTHONIOENCODING: "utf-8" }, maxBuffer: 50 * 1024 * 1024, timeout: 30 * 60 * 1000, encoding: "utf8" },
      (err, stdout) => {
        if (err) return reject(new Error(`判定できませんでした（${err.message.split("\n")[0]}）`));
        try {
          resolve(JSON.parse(stdout));
        } catch {
          reject(new Error("判定の結果を読めませんでした"));
        }
      }
    );
  });
}

// ウォッチリストの銘柄の状態（数十秒。10分間は同じ答え）
export const getScreenCodes = (codes: string[]): Promise<ScreenResult> =>
  cached(`screen:${codes.join(",")}`, () => runScreen(["--codes", ...codes]));

// 全銘柄（売買代金1億円以上）の判定は約8分かかるので、ボタンが押されたらサーバーの中で動かし、結果をファイルに残す
//   ファイルはこのフォルダの外（OS の一時フォルダ）に置く（GitHub にも、public にも入らない）
//   js-app と同じファイルを使うので、どちらで調べた結果も両方に出る
const SCREEN_CACHE = path.join(os.tmpdir(), "kabu-dashboard-screen.json");
const g = globalThis as unknown as { __universeJob?: { running: boolean; startedAt?: string; error?: string } };

export function universeScreen(start: boolean): UniverseScreenApi {
  let saved: { savedAt: string; data: ScreenResult } | null = null;
  try {
    saved = JSON.parse(fs.readFileSync(SCREEN_CACHE, "utf8"));
  } catch {
    saved = null;
  }
  const job = (g.__universeJob ??= { running: false });
  const fresh = saved && saved.savedAt.slice(0, 10) === ymd(new Date(Date.now() + 9 * 3600 * 1000)); // 日本時間の今日の分か
  if (start && !job.running) {
    g.__universeJob = { running: true, startedAt: new Date().toISOString() };
    runScreen(["--universe"])
      .then((data) => {
        fs.writeFileSync(SCREEN_CACHE, JSON.stringify({ savedAt: new Date(Date.now() + 9 * 3600 * 1000).toISOString().replace("Z", "+09:00"), data }));
        g.__universeJob = { running: false };
      })
      .catch((e: Error) => {
        g.__universeJob = { running: false, error: e.message };
      });
  }
  const now = g.__universeJob;
  if (now.running) return { status: "running", startedAt: now.startedAt, savedAt: saved?.savedAt, data: saved?.data };
  if (now.error) return { status: "error", error: now.error, savedAt: saved?.savedAt, data: saved?.data };
  if (saved) return { status: fresh ? "ready" : "idle", savedAt: saved.savedAt, data: saved.data };
  return { status: "idle" };
}
