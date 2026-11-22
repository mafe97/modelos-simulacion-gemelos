import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(await q(`SELECT * FROM simulaciones ORDER BY id DESC LIMIT 50`)) }
export async function POST(req: NextRequest) {
  const b = await req.json(), n = (v: any) => (Number.isFinite(+v) ? +v : null);
  const r = await q(
    `INSERT INTO simulaciones (semilla, dias, regla, cuadrillas, jornada, deuda_ans, incumplimiento, costo_total, terminadas, resumen)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [n(b.semilla), n(b.dias), String(b.regla || ""), n(b.cuadrillas), n(b.jornada), n(b.deuda_ans), n(b.incumplimiento), n(b.costo_total), n(b.terminadas), JSON.stringify(b.resumen ?? {})]);
  const id = r[0].id;
  for (const v of Array.isArray(b.validaciones) ? b.validaciones : [])
    await q(`INSERT INTO validaciones (simulacion_id, dia0, horizonte, decision, predicho, p10, p90, observado, dentro) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, n(v.dia0), n(v.H), String(v.label || ""), n(v.pred), n(v.lo), n(v.hi), n(v.obs), !!v.dentro]);
  return NextResponse.json({ id }, { status: 201 });
}
