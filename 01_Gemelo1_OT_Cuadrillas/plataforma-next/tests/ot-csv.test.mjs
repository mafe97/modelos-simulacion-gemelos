// Pruebas de la carga de OT por CSV (lib/ot-csv.ts se importa tal cual: Node quita los tipos de TypeScript).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { CAMPOS, COLUMNAS, ESPECIALIDADES, SUBZONAS, aEntrada, construirRefs, leerCsv, plantillaCsv, validarCsv } from "../lib/ot-csv.ts";

const D = JSON.parse(fs.readFileSync(new URL("../data/twin_data.json", import.meta.url), "utf8"));
const caso = fs.readFileSync(new URL("../../data/03_planificacion_caso_3_meses_2025.csv", import.meta.url), "utf8");

test("el formato tiene las mismas 21 columnas y el mismo orden que el CSV del taller", () => {
  const cab = leerCsv(caso).cabecera;
  assert.equal(COLUMNAS.length, 21); assert.deepEqual(COLUMNAS, cab); assert.equal(CAMPOS.length, 21);
});
test("los índices de especialidad y subzona coinciden con los del catálogo del gemelo", () => {
  assert.deepEqual([...ESPECIALIDADES], D.esps); assert.deepEqual([...SUBZONAS], D.subz);
});
test("la plantilla descargable es un CSV válido que pasa su propia validación", () => {
  const r = validarCsv(plantillaCsv());
  assert.ok(r.cabeceraOk); assert.equal(r.errores.length, 0); assert.equal(r.validas.length, 4); assert.equal(r.aptas, 3); assert.equal(r.noAptas, 1);
});
test("las primeras 2.000 filas del archivo real del taller se aceptan sin errores", () => {
  const corte = caso.split(/\r?\n/).slice(0, 2001).join("\n"), r = validarCsv(corte);
  assert.equal(r.errores.length, 0, JSON.stringify(r.errores.slice(0, 3))); assert.equal(r.validas.length, 2000);
});
test("falta una columna: se rechaza el archivo y se nombra la columna", () => {
  const r = validarCsv(plantillaCsv().replace("complejidad_sintetica", "complejidad"));
  assert.equal(r.cabeceraOk, false); assert.deepEqual(r.faltantes, ["complejidad_sintetica"]);
});
test("acepta punto y coma, comillas y columnas fuera de orden", () => {
  const f = leerCsv(plantillaCsv()), idx = [...f.cabecera.keys()].reverse();
  const txt = [idx.map(i => f.cabecera[i]), ...f.filas.map(x => idx.map(i => x[i]))].map(x => x.map(v => v.includes(",") ? `"${v}"` : v).join(";")).join("\n");
  const r = validarCsv(txt); assert.equal(r.separador, ";"); assert.equal(r.errores.length, 0); assert.equal(r.validas.length, 4);
});
test("reporta cada error con su fila y campo, y deja pasar las filas buenas", () => {
  const l = plantillaCsv().trim().split(/\r?\n/), mala = l[2].replace("OCCIDENTE", "NORTE").replace("2026-03-05", "2026-03-01");
  const r = validarCsv([l[0], mala, l[1]].join("\n"));
  assert.equal(r.validas.length, 1); assert.equal(r.filasConError, 1);
  assert.ok(r.errores.some(e => e.fila === 2 && e.campo === "subzona")); assert.ok(r.errores.some(e => e.fila === 2 && e.campo === "fecha_programacion"));
});
test("apta_programacion = 1 con una OT no viable es un error", () => {
  const l = plantillaCsv().trim().split(/\r?\n/), r = validarCsv([l[0], l[4].replace(",0,2026", ",1,2026")].join("\n"));
  assert.ok(r.errores.some(e => e.campo === "apta_programacion"));
});
test("un id_ot repetido en el archivo se cuenta una sola vez", () => {
  const l = plantillaCsv().trim().split(/\r?\n/), r = validarCsv([l[0], l[1], l[1], l[2]].join("\n"));
  assert.equal(r.validas.length, 2); assert.equal(r.repetidasEnArchivo, 1);
});
test("pasa una OT cargada a campos del motor con las referencias del catálogo", () => {
  const P = D.pool, filas = P.mun.map((m, i) => ({ municipio: D.mun[m], subzona: D.subz[P.sub[i]], vel: P.vel[i], de: P.de[i] })), refs = construirRefs(filas);
  const o = validarCsv(plantillaCsv()).validas[0], e = aEntrada(o, refs);
  assert.equal(e.esp, D.esps.indexOf("REDES")); assert.equal(e.sub, D.subz.indexOf("METROPOLITANA SUR")); assert.equal(e.tg, 115); assert.equal(e.dr, 4);
  assert.equal(e.vel, 0.496); assert.ok(e.de > 5 && e.de < 200); assert.equal(e.mu, 0.0255); assert.equal(e.ro, 2.6); // del 02-mar 09:30 al 05-mar 00:00
  const nuevo = aEntrada({ ...o, municipio: "MUNICIPIO NUEVO" }, refs); assert.ok(nuevo.de > 0); // respaldo por subzona
});
test("las tablas de la sección usan diseño fijo con colgroup y truncan el texto largo", () => {
  const src = fs.readFileSync(new URL("../components/cargar.tsx", import.meta.url), "utf8");
  assert.equal((src.match(/table-fixed/g) || []).length, (src.match(/<Cols w=/g) || []).length); assert.ok((src.match(/table-fixed/g) || []).length >= 5);
  assert.ok(src.includes('tdc = "truncate"') && /title=\{/.test(src));
});
