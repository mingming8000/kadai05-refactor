import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "株ダッシュボード（Next.js版）",
  description: "ウォッチリスト・指標・メモを1画面で見る個人用ダッシュボード",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <head>
        {/* js-app の index.html と同じ Google Fonts（Inter・Noto Sans JP） */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=Noto+Sans+JP:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
