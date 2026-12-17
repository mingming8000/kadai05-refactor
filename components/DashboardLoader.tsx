"use client";
// =========================================================
// ダッシュボードを、ブラウザの中だけで動かすための入口
//   ダッシュボードは最初から localStorage（ブラウザにしかない）を読むので、サーバーでは先に作らない（ssr: false）
//   dynamic(…, { ssr: false }) は "use client" のファイルの中でしか書けないので、この小さな部品を間にはさむ
// =========================================================
import dynamic from "next/dynamic";
import type { DashboardProps } from "./Dashboard";

const Dashboard = dynamic(() => import("./Dashboard"), {
  ssr: false,
  loading: () => <p className="empty" style={{ padding: 24 }}>読み込み中…</p>,
});

export default function DashboardLoader(props: DashboardProps) {
  return <Dashboard {...props} />;
}
