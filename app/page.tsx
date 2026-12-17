// =========================================================
// トップページ（/）。Server Component（"use client" がない）なので、サーバーの中で動く
//   固定データの JSON ファイル（public/data/*.json）をサーバーで読んで、画面の部品に渡す
//   （js-app では、画面が $.getJSON("data/app.json") で読んでいた）
//   銘柄一覧（stocks_jpx.json・約450KB）は大きいので、ここでは渡さず、検索を開いたときに画面が fetch する
// =========================================================
import fs from "node:fs";
import path from "node:path";
import DashboardLoader from "@/components/DashboardLoader";
import type { AppData, OmikujiItem, QuizQuestion } from "@/lib/types";

function readData<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", name), "utf8"));
}

export default function Home() {
  const app = readData<AppData>("app.json");
  const quiz = readData<{ questions: QuizQuestion[] }>("quiz.json").questions;
  const omikuji = readData<{ items: OmikujiItem[] }>("omikuji.json").items;
  const sector33 = readData<{ date: string; sectors: { name: string; change: number }[] }>("sector33.json");
  return <DashboardLoader app={app} quiz={quiz} omikuji={omikuji} sector33={sector33} />;
}
