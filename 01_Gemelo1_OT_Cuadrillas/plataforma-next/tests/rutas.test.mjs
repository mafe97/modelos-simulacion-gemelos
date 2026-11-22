import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
const src = fs.readFileSync(new URL("../components/rutas.tsx", import.meta.url), "utf8");
test("las tablas de rutas usan diseño fijo con colgroup (las columnas no saltan entre días)", () => {
  assert.equal((src.match(/table-fixed/g) || []).length, 2);
  assert.equal((src.match(/<Cols w=/g) || []).length, 2);
});
test("las celdas de texto largo se truncan y llevan title", () => {
  assert.ok(src.includes('tdc = "truncate"') && /title=\{ruta\}/.test(src) && /title=\{p\.mun\}/.test(src));
});
