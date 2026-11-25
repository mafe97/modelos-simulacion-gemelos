import { entradasCargadas } from "./ot-db";
import { q } from "./db";

export const REGLAS = ["FIFO", "ALEATORIA", "VENCIMIENTO", "MENOR_DURACION", "MENOR_HOLGURA", "DIFUSA", "OPTIMIZADA"] as const;
export type Regla = (typeof REGLAS)[number];

/** Estadística de la sección Comparación, calculada en SQL sobre las 1.000 semanas pareadas. */
export async function calcularStats() {
  const reglas: Record<string, any> = {};
  const base = await q(`
    SELECT regla, count(*)::int n, avg(incumpl) media, stddev_samp(incumpl) sd, min(incumpl) mn, max(incumpl) mx,
      percentile_cont(ARRAY[.05,.25,.5,.75,.95]) WITHIN GROUP (ORDER BY incumpl) qs,
      avg(costo_por_ot) cpo, avg(costo) cs, avg(min_desplaz) desp, avg(completadas) comp, avg(utilizacion) uti,
      avg(abiertas_vencidas) av, avg(ayudas) ay
    FROM semanas_mc GROUP BY regla`);
  const hist = await q(`
    SELECT regla, width_bucket(least(incumpl, 0.4999), 0, 0.5, 100) b, count(*)::int c FROM semanas_mc GROUP BY 1, 2`);
  let n = 0;
  for (const r of base) {
    n = r.n;
    const [p5, p25, p50, p75, p95] = r.qs.map(Number);
    reglas[r.regla] = {
      incumpl: { media: +r.media, sd: +r.sd, p5, p25, p50, p75, p95, min: +r.mn, max: +r.mx },
      hist: Array(100).fill(0), costo_por_ot: +r.cpo, costo_semana: +r.cs, min_desplaz: +r.desp, completadas: +r.comp,
      utilizacion: +r.uti, abiertas_vencidas: +r.av, ayudas: +r.ay,
    };
  }
  for (const h of hist) reglas[h.regla].hist[h.b - 1] = h.c;

  const pares: Record<string, any> = {};
  const dif = await q(`
    SELECT a.regla,
      avg(a.incumpl - f.incumpl) di, stddev_samp(a.incumpl - f.incumpl) si, avg(((a.incumpl - f.incumpl) < 0)::int) mi,
      avg(a.costo_por_ot - f.costo_por_ot) dc, stddev_samp(a.costo_por_ot - f.costo_por_ot) sc, avg(((a.costo_por_ot - f.costo_por_ot) < 0)::int) mc,
      count(*)::int n
    FROM semanas_mc a JOIN semanas_mc f ON f.rep = a.rep AND f.regla = 'FIFO' GROUP BY a.regla`);
  for (const d of dif) {
    const mk = (m: number, s: number, mejor: number) => {
      const se = s / Math.sqrt(d.n);
      return { dif: m, ic_lo: m - 1.96 * se, ic_hi: m + 1.96 * se, dz: s > 0 ? m / s : 0, t: se > 0 ? m / se : 0, mejor };
    };
    pares[d.regla] = { incumpl: mk(+d.di, +d.si || 0, +d.mi), costo: mk(+d.dc, +d.sc || 0, +d.mc) };
  }

  const disp = await q(`
    SELECT round(f.incumpl::numeric, 4) a, round(o.incumpl::numeric, 4) b
    FROM semanas_mc f JOIN semanas_mc o ON o.rep = f.rep AND o.regla = 'OPTIMIZADA'
    WHERE f.regla = 'FIFO' ORDER BY md5(f.rep::text) LIMIT 220`);
  const ops = await q(`
    SELECT modo, dia, avg(deuda) d FROM (
      SELECT modo, realidad, dia,
        sum(completadas_tarde) OVER (PARTITION BY modo, realidad ORDER BY dia) + abiertas_vencidas deuda
      FROM operacion_gemelo) t GROUP BY modo, dia ORDER BY modo, dia`);
  const operacion_dias: Record<string, number[]> = {};
  for (const r of ops) (operacion_dias[r.modo] ||= []).push(+r.d);
  const refs = await q(`SELECT clave, datos FROM resultados_ref`);
  const R: Record<string, any> = {};
  for (const r of refs) R[r.clave] = r.datos;
  const costo_vs_incumpl = Object.fromEntries(REGLAS.map(r => [r, [reglas[r].costo_por_ot, reglas[r].incumpl.media]]));
  return {
    n_semanas: n, reglas, pares, dispersion: disp.map(r => [+r.a, +r.b]), costo_vs_incumpl, operacion_dias,
    operacion: R.operacion, elegidas: R.elegidas, sincronizacion: R.sincronizacion, recursos: R.recursos,
    validacion_2026: R.validacion_2026, grid_top: R.grid_top,
  };
}
export type Stats = Awaited<ReturnType<typeof calcularStats>>;

const g = globalThis as unknown as { __stats?: Promise<Stats> };
export function stats(): Promise<Stats> {
  return (g.__stats ??= calcularStats().catch(e => { g.__stats = undefined; throw e }));
}

/** Datos del gemelo ensamblados desde las tablas relacionales (misma forma que usa el motor). */
export async function twinData() {
  const [cat, cua, par] = await Promise.all([
    q(`SELECT * FROM ot_catalogo ORDER BY i`), q(`SELECT * FROM cuadrillas ORDER BY id`), q(`SELECT clave, valor FROM parametros`),
  ]);
  const D: Record<string, any> = {};
  for (const p of par) D[p.clave] = p.valor;
  const mun: string[] = [], mi = new Map<string, number>();
  const pool: Record<string, number[]> = { esp: [], sub: [], tg: [], de: [], mu: [], sd: [], vel: [], dr: [], ro: [], pr: [], mun: [] };
  for (const r of cat) {
    if (!mi.has(r.municipio)) { mi.set(r.municipio, mun.length); mun.push(r.municipio) }
    pool.esp.push(r.especialidad); pool.sub.push(r.subzona); pool.tg.push(r.tg); pool.de.push(r.de); pool.mu.push(r.mu); pool.sd.push(r.sd);
    pool.vel.push(r.vel); pool.dr.push(r.dr); pool.ro.push(r.ro); pool.pr.push(r.prioridad); pool.mun.push(mi.get(r.municipio)!);
  }
  // OT cargadas por CSV (sección «Cargar OT»): se suman al catálogo base, así las llegadas simuladas también las muestrean.
  const cargadas: Record<string, number> = {};
  for (const e of await entradasCargadas().catch(() => [])) {
    if (!mi.has(e.municipio)) { mi.set(e.municipio, mun.length); mun.push(e.municipio) }
    cargadas[e.id_ot] = pool.tg.length;
    pool.esp.push(e.esp); pool.sub.push(e.sub); pool.tg.push(e.tg); pool.de.push(e.de); pool.mu.push(e.mu); pool.sd.push(e.sd);
    pool.vel.push(e.vel); pool.dr.push(e.dr); pool.ro.push(e.ro); pool.pr.push(e.pr); pool.mun.push(mi.get(e.municipio)!);
  }
  return { ...D, pool, mun, cargadas, crew_id: cua.map(c => c.id), crew_esp: cua.map(c => c.especialidad), crew_sub: cua.map(c => c.subzona), crew_h: cua.map(c => c.tarifa_hora), crew_km: cua.map(c => c.tarifa_km) } as any;
}
