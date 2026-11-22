import { q } from "./db";

/** Cifras de la portada, leídas de la base (resultados_ref) para no escribirlas a mano. */
export async function cifrasPortada() {
  const rows = await q<{ clave: string; datos: any }>(`SELECT clave, datos FROM resultados_ref WHERE clave IN ('operacion','recursos','lorenz')`);
  const get = (k: string) => rows.find(r => r.clave === k)?.datos;
  const op: any[] = get("operacion") ?? [], rec: any[] = get("recursos") ?? [];
  const fifo = op.find(x => x.modo === "FIFO fija"), gem = op.find(x => x.modo === "Gemelo diario");
  const f40 = rec.find(x => x.regla === "FIFO" && x.escenario === "Actual (40)"), o40 = rec.find(x => x.regla === "OPTIMIZADA" && x.escenario === "Actual (40)");
  const [c] = await q<{ ot: number; cuad: number; sem: number }>(`SELECT (SELECT count(*) FROM ot_catalogo)::int ot, (SELECT count(*) FROM cuadrillas)::int cuad, (SELECT count(DISTINCT rep) FROM semanas_mc)::int sem`).catch(() => [{ ot: 0, cuad: 0, sem: 0 }]);
  return {
    ot: c.ot, cuadrillas: c.cuad, semanas: c.sem,
    deudaMenos: fifo && gem ? -gem["deuda_vs_FIFO_%"] : null,
    incFifo: f40?.incumpl ?? null, incOpt: o40?.incumpl ?? null,
    modos: op as { modo: string; deuda_ANS: number }[],
  };
}
