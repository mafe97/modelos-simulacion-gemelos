// Carga los CSV/JSON del taller en PostgreSQL. Uso: node db/seed.mjs
import pg from "pg"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || "postgres://gemelo:gemelo@localhost:5433/gemelo_ot" });
const csv = f => { const [h, ...l] = fs.readFileSync(path.join(root, "data", f), "utf8").trim().split(/\r?\n/); const k = h.split(","); return l.map(r => { const v = r.split(","); return Object.fromEntries(k.map((c, i) => [c, v[i]])) }) };
const num = v => (v === "" || v == null ? null : Number(v));
async function bulk(c, table, cols, rows, size = 500) {
  for (let s = 0; s < rows.length; s += size) {
    const part = rows.slice(s, s + size), params = [], vals = part.map((r, j) => "(" + cols.map((_, k) => "$" + (j * cols.length + k + 1)).join(",") + ")");
    part.forEach(r => cols.forEach((_, k) => params.push(r[k])));
    await c.query(`INSERT INTO ${table} (${cols.join(",")}) VALUES ${vals.join(",")}`, params);
  }
}
const c = await pool.connect();
try {
  await c.query(fs.readFileSync(path.join(here, "schema.sql"), "utf8")); await c.query("BEGIN");
  const mc = csv("mc_reglas_test.csv");
  await bulk(c, "semanas_mc", ["rep", "regla", "completadas", "completadas_tarde", "abiertas", "abiertas_vencidas", "incumpl", "min_servicio", "min_desplaz", "km", "costo", "costo_por_ot", "visitas", "fallos", "incidentes", "min_extra", "ayudas", "utilizacion"],
    mc.map(r => [num(r.rep), r.regla, num(r.completadas), num(r.completadas_tarde), num(r.abiertas), num(r.abiertas_vencidas), num(r.incumpl), num(r.min_servicio), num(r.min_desplaz), num(r.km), num(r.costo), num(r.costo_por_ot), num(r.visitas), num(r.fallos), num(r.incidentes), num(r.min_extra), num(r.ayudas), num(r.utilizacion)]));
  const go = csv("gemelo_operacion.csv");
  await bulk(c, "operacion_gemelo", ["modo", "realidad", "dia", "regla", "elegida", "completadas", "completadas_tarde", "abiertas", "abiertas_vencidas", "incumpl", "costo", "costo_por_ot"],
    go.map(r => [r.modo, num(r.realidad), num(r.dia), r.regla, r.elegida || null, num(r.completadas), num(r.completadas_tarde), num(r.abiertas), num(r.abiertas_vencidas), num(r.incumpl), num(r.costo), num(r.costo_por_ot)]));
  const D = JSON.parse(fs.readFileSync(path.join(root, "data", "twin_data.json"), "utf8")), P = D.pool;
  const cat = P.esp.map((_, i) => [i, D.mun[P.mun[i]], P.esp[i], P.sub[i], P.pr[i], P.tg[i], P.de[i], P.mu[i], P.sd[i], P.vel[i], P.dr[i], P.ro[i]]);
  await bulk(c, "ot_catalogo", ["i", "municipio", "especialidad", "subzona", "prioridad", "tg", "de", "mu", "sd", "vel", "dr", "ro"], cat, 1000);
  await bulk(c, "cuadrillas", ["id", "especialidad", "subzona", "tarifa_hora", "tarifa_km"], D.crew_id.map((id, k) => [id, D.crew_esp[k], D.crew_sub[k], D.crew_h[k], D.crew_km[k]]));
  const skip = new Set(["pool", "mun", "crew_esp", "crew_sub", "crew_id", "crew_h", "crew_km"]);
  for (const [k, v] of Object.entries(D)) if (!skip.has(k)) await c.query("INSERT INTO parametros VALUES ($1,$2)", [k, JSON.stringify(v)]);
  const Rr = JSON.parse(fs.readFileSync(path.join(root, "data", "resultados_taller_final.json"), "utf8"));
  for (const k of ["operacion", "elegidas", "sincronizacion", "recursos", "validacion_2026", "grid_top", "mariposa", "lorenz", "r_caos"]) await c.query("INSERT INTO resultados_ref VALUES ($1,$2)", [k, JSON.stringify(Rr[k])]);
  for (const d of JSON.parse(fs.readFileSync(path.join(here, "documentos.json"), "utf8"))) await c.query("INSERT INTO documentos VALUES ($1,$2,$3,$4)", [d.slug, d.titulo, d.orden, d.html]);
  for (const g of JSON.parse(fs.readFileSync(path.join(here, "glosario.json"), "utf8"))) await c.query("INSERT INTO glosario VALUES ($1,$2)", [g.termino, g.definicion]);
  await c.query("INSERT INTO bitacora (tipo,texto) VALUES ('sistema','Base de datos inicializada con 1.000 semanas simuladas por regla.')");
  await c.query("COMMIT");
  for (const t of ["semanas_mc", "operacion_gemelo", "ot_catalogo", "cuadrillas", "parametros", "resultados_ref", "documentos", "glosario"]) console.log(t, (await c.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
} catch (e) { await c.query("ROLLBACK").catch(() => {}); console.error(e); process.exit(1) } finally { c.release(); await pool.end() }
