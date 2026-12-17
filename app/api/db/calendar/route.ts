// /api/db/calendar?codes=7203,6758 … ウォッチリストの次の決算発表と配当（銘柄コードだけを受け付ける・最大100銘柄）
import { parseCodes, part } from "@/lib/server/common";
import { getDbCalendar } from "@/lib/server/db";

export async function GET(req: Request) {
  const codes = parseCodes(new URL(req.url).searchParams.get("codes"), /^[0-9A-Z]{4,5}$/, 100);
  return Response.json(await part(() => getDbCalendar(codes)));
}
