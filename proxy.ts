// =========================================================
// Basic 認証（見られる人を限定する）
//   ページを開く前に、ブラウザが ID とパスワードを聞いてくる。正しいときだけ中に入れる
//   画面だけでなく /api/… にもかけるので、知らない人が J-Quants のキーを使うこともできない
//   ID とパスワードは環境変数（手元は .env.local、Vercel は Environment Variables）に置く。コードには書かない
// =========================================================
import { NextResponse, type NextRequest } from "next/server";

/** 同じ長さの時間で比べる（何文字目まで合っているかを、かかった時間から推測されないように） */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function proxy(request: NextRequest) {
  const user = process.env.BASIC_AUTH_USER;
  const password = process.env.BASIC_AUTH_PASSWORD;

  // 設定し忘れたときは、だれも入れない（うっかり全公開にならないように）
  if (!user || !password) {
    return new NextResponse("認証の設定（BASIC_AUTH_USER・BASIC_AUTH_PASSWORD）がありません", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // ブラウザは「Basic ＋ base64(ID:パスワード)」を Authorization ヘッダーで送ってくる
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const sep = decoded.indexOf(":");
      const okUser = safeEqual(decoded.slice(0, sep), user);
      const okPass = safeEqual(decoded.slice(sep + 1), password);
      if (sep >= 0 && okUser && okPass) return NextResponse.next();
    } catch {
      // base64 として読めない → 下の 401 へ
    }
  }

  // 401 と WWW-Authenticate を返すと、ブラウザが ID・パスワードの入力欄を出す
  return new NextResponse("ID かパスワードが違います", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="kabu-dashboard", charset="UTF-8"',
      "content-type": "text/plain; charset=utf-8",
    },
  });
}

// Next.js の JS・CSS など（中身はだれでも同じで、秘密は入っていない）だけは認証なしで通す
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
