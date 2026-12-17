"use client";
// =========================================================
// Chart.js のグラフを描く部品（js-app では new Chart($("#perChart")[0], …) と直接描いていた）
//   <canvas> を useRef でつかみ、useEffect の中で new Chart する。描き直す前と、部品が消えるときに destroy する
//   設定（config）が変わったときだけ描き直す（中身を JSON の文字にして比べる）
// =========================================================
import { useEffect, useRef } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";

Chart.register(...registerables); // 棒・線などの部品をまとめて使えるようにする

export default function ChartCanvas({ config }: { config: ChartConfiguration }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(config);
  useEffect(() => {
    if (!ref.current) return;
    const chart = new Chart(ref.current, JSON.parse(key));
    return () => chart.destroy(); // 次に描く前・部品が消えるときに片づける
  }, [key]);
  return <canvas ref={ref} />;
}
