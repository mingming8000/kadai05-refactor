// /api/market … TOPIX などの指数と、33業種の騰落（J-Quants）
import { apiMarket } from "@/lib/server/jquants";

export async function GET() {
  return Response.json(await apiMarket());
}
