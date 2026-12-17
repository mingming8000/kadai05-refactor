// /api/db/market … 信用情報データベース（自分のパソコンの SQLite）。KABU_DB_DIR が未設定なら { ok: false, error } を返す
import { part } from "@/lib/server/common";
import { getDbMarket } from "@/lib/server/db";

export async function GET() {
  return Response.json(await part(getDbMarket));
}
