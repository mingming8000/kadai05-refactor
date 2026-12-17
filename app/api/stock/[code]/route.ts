// /api/stock/7203 … 株価・業績・信用残（J-Quants）と適時開示（TDnet）
//   js-app の server.ts の「/api/stock/…」と同じ。API キーはサーバーの中だけで使う
import { apiStock } from "@/lib/server/jquants";

export async function GET(_req: Request, ctx: RouteContext<"/api/stock/[code]">) {
  const { code } = await ctx.params;
  if (!/^[0-9A-Za-z]{4,5}$/.test(code)) return Response.json({ error: "銘柄コードの形が違います" }, { status: 404 });
  return Response.json(await apiStock(code.toUpperCase()));
}
