import { NextResponse } from "next/server";
import { twinData } from "@/lib/stats";
export const dynamic = "force-dynamic";
const g = globalThis as unknown as { __twin?: Promise<any> };
export async function GET() {
  const d = await (g.__twin ??= twinData().catch(e => { g.__twin = undefined; throw e }));
  return NextResponse.json(d, { headers: { "Cache-Control": "public, max-age=300" } });
}
