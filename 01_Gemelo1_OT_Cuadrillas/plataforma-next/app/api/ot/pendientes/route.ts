import { NextResponse } from "next/server";
import { entradasCargadas } from "@/lib/ot-db";
export const dynamic = "force-dynamic";
/** OT aptas cargadas por CSV, ya traducidas a los campos del motor. La Demo las lee para inyectarlas al backlog sin recargar la página. */
export async function GET() {
  return NextResponse.json({ entradas: await entradasCargadas() }, { headers: { "Cache-Control": "no-store" } });
}
