import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(await q(`SELECT * FROM decisiones ORDER BY id DESC LIMIT 50`)) }
export async function POST(req: NextRequest) {
  const b = await req.json();
  if (typeof b.informe !== "string" || !b.informe.trim() || b.informe.length > 20000) return NextResponse.json({ error: "informe inválido" }, { status: 400 });
  const r = await q(`INSERT INTO decisiones (titulo, regla, fuente, meta, tope_costo, pesos, informe) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [String(b.titulo || "Decisión").slice(0, 200), String(b.regla || ""), String(b.fuente || ""), Number(b.meta) || null, Number(b.tope) || null, JSON.stringify(b.pesos ?? {}), b.informe]);
  return NextResponse.json({ id: r[0].id }, { status: 201 });
}
