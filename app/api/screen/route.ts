// /api/screen?codes=7203,6758 … ウォッチリストの銘柄のテクニカル条件（3段押し目）の状態（最大50銘柄）
import { parseCodes, part } from "@/lib/server/common";
import { getScreenCodes } from "@/lib/server/screen";

export async function GET(req: Request) {
  const codes = parseCodes(new URL(req.url).searchParams.get("codes"), /^[0-9][0-9A-Z]{3}$/, 50);
  return Response.json(await part(() => getScreenCodes(codes)));
}
