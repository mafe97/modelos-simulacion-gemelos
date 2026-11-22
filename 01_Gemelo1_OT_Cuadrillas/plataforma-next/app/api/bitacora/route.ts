import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json(await q(`SELECT id, creada, tipo, texto FROM bitacora ORDER BY id DESC LIMIT 100`)) }
export async function POST(req: NextRequest) {
  const { texto, tipo } = await req.json();
  if (typeof texto !== "string" || !texto.trim() || texto.length > 2000) return NextResponse.json({ error: "texto inválido" }, { status: 400 });
  const r = await q(`INSERT INTO bitacora (tipo, texto) VALUES ($1, $2) RETURNING id, creada, tipo, texto`, [tipo === "decision" ? "decision" : "nota", texto.trim()]);
  return NextResponse.json(r[0], { status: 201 });
}
export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  await q(`DELETE FROM bitacora WHERE id = $1 AND tipo <> 'sistema'`, [id]);
  return NextResponse.json({ ok: true });
}
