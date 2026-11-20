import { NextResponse } from "next/server";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  const [simulaciones, decisiones, validaciones, bitacora] = await Promise.all([
    q(`SELECT * FROM simulaciones ORDER BY id DESC LIMIT 30`), q(`SELECT * FROM decisiones ORDER BY id DESC LIMIT 30`),
    q(`SELECT * FROM validaciones ORDER BY id DESC LIMIT 60`), q(`SELECT id, creada, tipo, texto FROM bitacora ORDER BY id DESC LIMIT 60`)]);
  return NextResponse.json({ simulaciones, decisiones, validaciones, bitacora });
}
