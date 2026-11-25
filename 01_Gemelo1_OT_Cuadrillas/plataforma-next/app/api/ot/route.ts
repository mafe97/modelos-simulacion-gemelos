import { NextRequest, NextResponse } from "next/server";
import { validarCsv, MAX_FILAS } from "@/lib/ot-csv";
import { borrarLote, borrarTodo, idsCargados, registrarLote, resumen } from "@/lib/ot-db";
export const dynamic = "force-dynamic";
const g = globalThis as unknown as { __twin?: unknown };
/** El catálogo del gemelo (/api/twin) incluye las OT cargadas: hay que rearmarlo cuando cambian. */
const invalidar = () => { g.__twin = undefined };

export async function GET() { return NextResponse.json(await resumen()) }

/** Recibe { archivo, csv, soloValidas }. Vuelve a validar en el servidor: nunca se confía en la vista previa del navegador. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.csv !== "string" || !b.csv.trim()) return NextResponse.json({ error: "Falta el contenido del CSV." }, { status: 400 });
  if (b.csv.length > 15_000_000) return NextResponse.json({ error: "El archivo supera 15 MB." }, { status: 413 });
  const archivo = typeof b.archivo === "string" && b.archivo.trim() ? b.archivo.trim() : "carga.csv";
  const previo = validarCsv(b.csv);
  if (!previo.cabeceraOk) return NextResponse.json({ error: previo.faltantes.length ? `Faltan columnas: ${previo.faltantes.join(", ")}.` : previo.avisos[0] ?? "Encabezado inválido.", faltantes: previo.faltantes }, { status: 400 });
  if (previo.errores.length && !b.soloValidas) return NextResponse.json({ error: `${previo.filasConError} fila(s) tienen errores. Corríjalas o cargue solo las válidas.`, errores: previo.errores.slice(0, 50) }, { status: 422 });
  if (!previo.validas.length) return NextResponse.json({ error: "No hay filas válidas para cargar.", errores: previo.errores.slice(0, 50) }, { status: 422 });
  if (previo.validas.length > MAX_FILAS) return NextResponse.json({ error: `Máximo ${MAX_FILAS} filas por carga.` }, { status: 413 });
  const r = await registrarLote(archivo, previo.leidas, previo.validas);
  if (r.nuevas) invalidar();
  return NextResponse.json({ ok: true, ...r, conError: previo.filasConError, avisos: previo.avisos }, { status: r.nuevas ? 201 : 200 });
}

/** DELETE ?lote=ID borra un lote; DELETE ?todo=1 borra todo lo cargado por CSV (no toca el catálogo base). */
export async function DELETE(req: NextRequest) {
  const u = req.nextUrl.searchParams, lote = Number(u.get("lote"));
  const n = u.get("todo") === "1" ? await borrarTodo() : Number.isInteger(lote) && lote > 0 ? await borrarLote(lote) : -1;
  if (n < 0) return NextResponse.json({ error: "Indique ?lote=ID o ?todo=1." }, { status: 400 });
  invalidar(); return NextResponse.json({ ok: true, lotes: n });
}
