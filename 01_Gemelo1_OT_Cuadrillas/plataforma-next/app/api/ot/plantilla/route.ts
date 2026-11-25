import { plantillaCsv } from "@/lib/ot-csv";
export const dynamic = "force-static";
export function GET() {
  return new Response(plantillaCsv(), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="plantilla_ot_cuadriga.csv"' } });
}
