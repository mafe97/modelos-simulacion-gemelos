import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
const ok = (s: unknown, max: number): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= max;
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  if (!ok(b.nombre, 120) || !ok(b.mensaje, 2000) || !ok(b.correo, 160) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.correo.trim()))
    return NextResponse.json({ error: "Revise nombre, correo y mensaje." }, { status: 400 });
  const org = typeof b.organizacion === "string" ? b.organizacion.trim().slice(0, 160) : null;
  const r = await q(`INSERT INTO contactos (nombre, correo, organizacion, mensaje) VALUES ($1,$2,$3,$4) RETURNING id`, [b.nombre.trim(), b.correo.trim(), org || null, b.mensaje.trim()]);
  return NextResponse.json({ ok: true, id: r[0].id }, { status: 201 });
}
