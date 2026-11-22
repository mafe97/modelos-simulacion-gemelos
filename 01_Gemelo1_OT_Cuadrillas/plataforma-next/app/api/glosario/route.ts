import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const s = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 80);
  const rows = s
    ? await q(`SELECT termino, definicion FROM glosario WHERE (termino || ' ' || definicion) ILIKE '%' || $1 || '%' ORDER BY termino`, [s])
    : await q(`SELECT termino, definicion FROM glosario ORDER BY termino`);
  return NextResponse.json(rows);
}
