// /api/db/stock/7203 … 銘柄ごとの信用の売買内訳・空売り残高の報告・決算と配当の予定・指標の推移（信用情報DB）
import { part } from "@/lib/server/common";
import { getDbStock } from "@/lib/server/db";

export async function GET(_req: Request, ctx: RouteContext<"/api/db/stock/[code]">) {
  const { code } = await ctx.params;
  if (!/^[0-9A-Za-z]{4,5}$/.test(code)) return Response.json({ error: "銘柄コードの形が違います" }, { status: 404 });
  return Response.json(await part(() => getDbStock(code.toUpperCase())));
}
