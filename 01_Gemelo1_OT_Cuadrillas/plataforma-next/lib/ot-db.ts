// Persistencia de las OT cargadas por CSV (tablas ot_lotes y ot_cargadas) y su paso al catálogo del gemelo.
// Las tablas se crean solas si faltan (IF NOT EXISTS) y NO las borra `npm run db:seed`: lo cargado por el usuario se conserva.
import { q, pool } from "./db";
import { aEntrada, construirRefs, type EntradaCatalogo, type OtFila } from "./ot-csv";

export const DDL = `
CREATE TABLE IF NOT EXISTS ot_lotes (
  id serial PRIMARY KEY, creado timestamptz DEFAULT now(), archivo text NOT NULL,
  leidas int NOT NULL, nuevas int NOT NULL, omitidas int NOT NULL, aptas int NOT NULL
);
CREATE TABLE IF NOT EXISTS ot_cargadas (
  id_ot text PRIMARY KEY, lote int NOT NULL REFERENCES ot_lotes(id) ON DELETE CASCADE, cargada timestamptz DEFAULT now(),
  fecha_hora_recibo timestamp NOT NULL, producto text, tipo_trabajo text, actividad text, municipio text NOT NULL, subzona text NOT NULL,
  tipo_direccion text NOT NULL, especialidad_requerida text NOT NULL, dias_ans_pactados smallint NOT NULL, fecha_limite_ans_vigente timestamp,
  ans_reprogramado smallint NOT NULL DEFAULT 0, viabilidad_inicial text NOT NULL, complejidad_sintetica text NOT NULL, tiempo_target_min smallint NOT NULL,
  fecha_programacion date NOT NULL, dias_restantes_ans smallint NOT NULL, estado_ans_programacion text, prioridad_proxy_0_100 smallint NOT NULL,
  apta_programacion smallint NOT NULL, anio_programacion smallint
);
CREATE INDEX IF NOT EXISTS ot_cargadas_lote ON ot_cargadas (lote);`;

const g = globalThis as unknown as { __otTablas?: Promise<void> };
export const asegurarTablas = () => (g.__otTablas ??= pool.query(DDL).then(() => {}).catch(e => { g.__otTablas = undefined; throw e }));

/** Las columnas de la tabla en el mismo orden del CSV (más `lote`). */
const COLS = ["id_ot", "fecha_hora_recibo", "producto", "tipo_trabajo", "actividad", "municipio", "subzona", "tipo_direccion", "especialidad_requerida", "dias_ans_pactados", "fecha_limite_ans_vigente",
  "ans_reprogramado", "viabilidad_inicial", "complejidad_sintetica", "tiempo_target_min", "fecha_programacion", "dias_restantes_ans", "estado_ans_programacion", "prioridad_proxy_0_100", "apta_programacion", "anio_programacion"] as const;
const SEL = COLS.map(c => c === "fecha_hora_recibo" || c === "fecha_limite_ans_vigente" ? `to_char(${c}, 'YYYY-MM-DD HH24:MI:SS') AS ${c}` : c === "fecha_programacion" ? `to_char(${c}, 'YYYY-MM-DD') AS ${c}` : c).join(", ");

/** Registra un lote: inserta las OT nuevas y omite las que ya existían. Devuelve cuántas quedaron. */
export async function registrarLote(archivo: string, leidas: number, filas: OtFila[]) {
  await asegurarTablas();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const lote = (await c.query(`INSERT INTO ot_lotes (archivo, leidas, nuevas, omitidas, aptas) VALUES ($1,$2,0,0,0) RETURNING id`, [archivo.slice(0, 200), leidas])).rows[0].id as number;
    let nuevas = 0, aptas = 0;
    for (let s = 0; s < filas.length; s += 400) {
      const parte = filas.slice(s, s + 400), params: any[] = [], vals = parte.map((f, j) => {
        const base = j * (COLS.length + 1); params.push(lote, ...COLS.map(k => (f as any)[k] === "" ? null : (f as any)[k]));
        return "(" + Array.from({ length: COLS.length + 1 }, (_, k) => "$" + (base + k + 1)).join(",") + ")";
      });
      const r = await c.query(`INSERT INTO ot_cargadas (lote, ${COLS.join(",")}) VALUES ${vals.join(",")} ON CONFLICT (id_ot) DO NOTHING RETURNING apta_programacion`, params);
      nuevas += r.rowCount ?? 0; aptas += r.rows.filter(x => x.apta_programacion === 1).length;
    }
    const omitidas = filas.length - nuevas;
    if (nuevas === 0) { await c.query(`DELETE FROM ot_lotes WHERE id=$1`, [lote]); await c.query("COMMIT"); return { lote: null, nuevas, omitidas, aptas } }
    await c.query(`UPDATE ot_lotes SET nuevas=$2, omitidas=$3, aptas=$4 WHERE id=$1`, [lote, nuevas, omitidas, aptas]);
    await c.query(`INSERT INTO bitacora (tipo, texto) VALUES ('sistema', $1)`, [`Carga de OT por CSV («${archivo.slice(0, 80)}»): ${nuevas} nuevas (${aptas} aptas), ${omitidas} omitidas por ya existir.`]);
    await c.query("COMMIT"); return { lote, nuevas, omitidas, aptas };
  } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e } finally { c.release() }
}

export async function idsCargados(ids: string[]): Promise<Set<string>> {
  await asegurarTablas(); if (!ids.length) return new Set();
  const r = await q<{ id_ot: string }>(`SELECT id_ot FROM ot_cargadas WHERE id_ot = ANY($1)`, [ids]); return new Set(r.map(x => x.id_ot));
}

export async function resumen() {
  await asegurarTablas();
  const [tot, lotes, ultimas] = await Promise.all([
    q(`SELECT count(*)::int AS total, count(*) FILTER (WHERE apta_programacion = 1)::int AS aptas, count(DISTINCT municipio)::int AS municipios, max(cargada) AS ultima FROM ot_cargadas`),
    q(`SELECT id, creado, archivo, leidas, nuevas, omitidas, aptas FROM ot_lotes ORDER BY id DESC LIMIT 20`),
    q(`SELECT ${SEL}, lote FROM ot_cargadas ORDER BY cargada DESC, id_ot LIMIT 25`),
  ]);
  return { ...tot[0], lotes, ultimas };
}

export async function borrarLote(id: number) { await asegurarTablas(); return (await pool.query(`DELETE FROM ot_lotes WHERE id=$1`, [id])).rowCount ?? 0 }
export async function borrarTodo() { await asegurarTablas(); return (await pool.query(`DELETE FROM ot_lotes`)).rowCount ?? 0 }

/** Referencias de desplazamiento calculadas sobre el catálogo base (11.153 OT calibradas con 2025). */
async function refs() {
  const r = await q(`SELECT municipio, subzona, vel, avg(de) AS de FROM ot_catalogo GROUP BY 1,2,3`);
  const nombres = (await q<{ clave: string; valor: any }>(`SELECT clave, valor FROM parametros WHERE clave='subz'`))[0]?.valor as string[] | undefined;
  return construirRefs(r.map((x: any) => ({ municipio: x.municipio, subzona: nombres ? nombres[x.subzona] : String(x.subzona), vel: +x.vel, de: +x.de })));
}

/** OT aptas cargadas, ya convertidas a campos del motor. */
export async function entradasCargadas(): Promise<EntradaCatalogo[]> {
  await asegurarTablas();
  const [filas, R] = await Promise.all([q<OtFila>(`SELECT ${SEL} FROM ot_cargadas WHERE apta_programacion = 1 ORDER BY cargada, id_ot`), refs()]);
  return filas.map(f => aEntrada(f, R));
}
