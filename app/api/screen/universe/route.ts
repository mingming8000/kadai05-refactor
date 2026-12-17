// /api/screen/universe … 全銘柄の判定（約8分）。?start=1 で、まだ動いていなければ始める。結果はできていれば返す
import { universeScreen } from "@/lib/server/screen";

export async function GET(req: Request) {
  const start = new URL(req.url).searchParams.get("start") === "1";
  return Response.json({ ok: true, data: universeScreen(start) });
}
