// /api/nikkei … 日経平均（Yahoo!ファイナンス。ブラウザからは CORS で呼べないので、サーバーが代わりに取る）
import { part } from "@/lib/server/common";
import { getNikkei } from "@/lib/server/jquants";

export async function GET() {
  return Response.json(await part(getNikkei));
}
