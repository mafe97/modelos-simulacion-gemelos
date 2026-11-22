/** Lógica y anchos de columna de «Rutas y turnos». Módulo plano (sin "use client") para poder importarlo desde servidor y pruebas. */
export const INICIO_TURNO = 6.5 * 60;   // 06:30, igual que el reloj del Gantt
export const TURNO_NOMINAL = 540;       // minutos; lo que pase de aquí es hora extra

/** Anchos fijos (px) para que las columnas no salten al cambiar de día o de cuadrilla. La columna `null` toma el resto. */
export const COLS_RESUMEN = [96, 120, null, 64, 84, 84, 84, 92, 84] as const;
export const COLS_DETALLE = [44, 76, 72, 150, 120, 84, 72, 84, 76, 112] as const;

export const hora = (min: number) => { const t = Math.round(INICIO_TURNO + min), h = Math.floor(t / 60) % 24; return String(h).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0") };

export interface Parada { n: number; ot: number; llega: number; sale: number; td: number; km: number; ts: number; fallo: boolean; apoyo: boolean; mun: string; sub: string }
export interface Ruta { k: number; paradas: Parada[]; traslado: number; servicio: number; km: number; fin: number; extra: number; apoyos: number; fallidas: number }

/** Agrupa el registro de visitas del día en una ruta ordenada por cuadrilla. `info(o)` entrega municipio, subzona y km/min de cada OT. */
export function rutasDelDia(log: { k: number; t: number; td: number; ts: number; fallo: boolean; ayu: boolean; ot: any }[], info: (o: any) => { mun: string; sub: string; vel: number }): Ruta[] {
  const por = new Map<number, typeof log>();
  for (const v of log) { const a = por.get(v.k); if (a) a.push(v); else por.set(v.k, [v]) }
  return [...por.entries()].sort((a, b) => a[0] - b[0]).map(([k, vs]) => {
    vs = [...vs].sort((a, b) => a.t - b.t);
    const paradas = vs.map((v, i) => { const x = info(v.ot); return { n: i + 1, ot: v.ot.id ?? v.ot.i, llega: v.t + v.td, sale: v.t + v.td + v.ts, td: v.td, km: v.td * x.vel, ts: v.ts, fallo: v.fallo, apoyo: v.ayu, mun: x.mun, sub: x.sub } });
    const fin = paradas.at(-1)!.sale;
    return { k, paradas, traslado: sum(paradas, "td"), servicio: sum(paradas, "ts"), km: sum(paradas, "km"), fin, extra: Math.max(0, fin - TURNO_NOMINAL), apoyos: paradas.filter(p => p.apoyo).length, fallidas: paradas.filter(p => p.fallo).length };
  });
}
const sum = (a: Parada[], k: "td" | "ts" | "km") => a.reduce((s, p) => s + p[k], 0);
