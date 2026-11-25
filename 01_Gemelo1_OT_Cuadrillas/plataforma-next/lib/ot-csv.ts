// Carga de OT por CSV: formato, validación y paso al catálogo del gemelo.
// Módulo plano (sin React ni base de datos): lo usan el navegador (vista previa), las rutas /api/ot y las pruebas.
//
// FORMATO. Es el mismo CSV que consume el taller (archivo 03_planificacion_caso_3_meses_2025.csv): 21 columnas.
// Son datos «de entrada conocidos al programar»: nunca se cargan resultados (tiempo real de servicio, incidente,
// costo...), porque eso sería fuga de información hacia el modelo (ver el diccionario 08_diccionario_pedagogico.csv).

export interface Campo {
  campo: string; tipo: string; obligatorio: boolean; valores: string; ejemplo: string; comentario: string;
}

export const SUBZONAS = ["METROPOLITANA SUR", "NORDESTE", "OCCIDENTE", "ORIENTE", "SUROESTE"] as const;
export const ESPECIALIDADES = ["CONEXIONES", "INFRAESTRUCTURA", "MEDIDA_ESPECIAL", "REDES"] as const;
export const DIRECCIONES = ["URBANO", "RURAL"] as const;
export const COMPLEJIDADES = ["ALTA", "MEDIA", "BAJA"] as const;
export const VIABILIDADES = ["VIABLE", "TEMPORALMENTE_NO_VIABLE", "NO_VIABLE"] as const;
export const ESTADOS_ANS = ["A_TIEMPO", "ALERTA", "ALERTA_0_DIAS", "VENCIDO"] as const;

/** Las 21 columnas, en el orden del archivo del taller. Es también el diccionario que se muestra en la pantalla. */
export const CAMPOS: Campo[] = [
  { campo: "id_ot", tipo: "texto", obligatorio: true, valores: "único; letras, números, guion", ejemplo: "OT-26000001", comentario: "Identificador de la OT. Si ya fue cargada, la fila se omite (no se duplica)." },
  { campo: "fecha_hora_recibo", tipo: "fecha y hora", obligatorio: true, valores: "AAAA-MM-DD HH:MM:SS", ejemplo: "2026-03-02 09:30:44", comentario: "Cuándo entró la OT. Define cuántos días lleva esperando al programarla." },
  { campo: "producto", tipo: "texto", obligatorio: false, valores: "ENERES, ENECNX, ENEMRT, ENENOR, ENEPRE, ENEGED…", ejemplo: "ENERES", comentario: "Informativo: el gemelo no lo usa para decidir." },
  { campo: "tipo_trabajo", tipo: "texto", obligatorio: false, valores: "NUEVO, CAMBI, RETIR, REUBI…", ejemplo: "NUEVO", comentario: "Informativo." },
  { campo: "actividad", tipo: "texto", obligatorio: false, valores: "código de actividad", ejemplo: "ALEGA", comentario: "Informativo." },
  { campo: "municipio", tipo: "texto", obligatorio: true, valores: "municipio de Antioquia en mayúsculas", ejemplo: "SAN JERÓNIMO", comentario: "Define el desplazamiento esperado. Si es nuevo en el catálogo se usa el promedio de su subzona." },
  { campo: "subzona", tipo: "categoría", obligatorio: true, valores: SUBZONAS.join(", "), ejemplo: "OCCIDENTE", comentario: "Debe ser una de las 5 subzonas con cuadrillas: de ella depende qué cuadrilla puede atenderla sin apoyo." },
  { campo: "tipo_direccion", tipo: "categoría", obligatorio: true, valores: DIRECCIONES.join(", "), ejemplo: "RURAL", comentario: "Define la velocidad de traslado (km por minuto) del desplazamiento." },
  { campo: "especialidad_requerida", tipo: "categoría", obligatorio: true, valores: ESPECIALIDADES.join(", "), ejemplo: "REDES", comentario: "Compatibilidad estricta: solo la atienden cuadrillas de esa especialidad." },
  { campo: "dias_ans_pactados", tipo: "entero", obligatorio: true, valores: "1 a 60", ejemplo: "10", comentario: "Plazo del acuerdo de nivel de servicio (ANS), en días." },
  { campo: "fecha_limite_ans_vigente", tipo: "fecha y hora", obligatorio: false, valores: "AAAA-MM-DD HH:MM:SS o vacío", ejemplo: "2026-03-16 09:30:44", comentario: "Vencimiento vigente (con extensiones autorizadas). El gemelo usa dias_restantes_ans, no esta fecha." },
  { campo: "ans_reprogramado", tipo: "binario", obligatorio: false, valores: "0 o 1", ejemplo: "0", comentario: "1 si el ANS fue extendido. Vacío se toma como 0." },
  { campo: "viabilidad_inicial", tipo: "categoría", obligatorio: true, valores: VIABILIDADES.join(", "), ejemplo: "VIABLE", comentario: "Solo las VIABLE pueden ser aptas para programar." },
  { campo: "complejidad_sintetica", tipo: "categoría", obligatorio: true, valores: COMPLEJIDADES.join(", "), ejemplo: "MEDIA", comentario: "Define la distribución del tiempo real de servicio (lognormal) que el gemelo sortea." },
  { campo: "tiempo_target_min", tipo: "entero", obligatorio: true, valores: "1 a 540", ejemplo: "135", comentario: "Duración planificada nominal, en minutos. No es el tiempo observado." },
  { campo: "fecha_programacion", tipo: "fecha", obligatorio: true, valores: "AAAA-MM-DD", ejemplo: "2026-03-05", comentario: "Día del corte de planificación. No puede ser anterior a la fecha de recibo." },
  { campo: "dias_restantes_ans", tipo: "entero", obligatorio: true, valores: "−30 a 60 (puede ser negativo)", ejemplo: "-1", comentario: "Días hábiles que quedan al programar; negativo = ya vencida. Debe ser el valor conocido ese día (sin extensiones posteriores)." },
  { campo: "estado_ans_programacion", tipo: "categoría", obligatorio: false, valores: ESTADOS_ANS.join(", "), ejemplo: "A_TIEMPO", comentario: "Informativo; el gemelo calcula el estado con dias_restantes_ans." },
  { campo: "prioridad_proxy_0_100", tipo: "entero", obligatorio: true, valores: "0 a 100", ejemplo: "55", comentario: "Supuesto pedagógico (complejidad 25/55/85 + 8 si es rural + 5 si es medida especial). Alimenta la regla de urgencia difusa." },
  { campo: "apta_programacion", tipo: "binario", obligatorio: true, valores: "1 solo si la viabilidad es VIABLE; si no, 0", ejemplo: "1", comentario: "Solo las aptas (1) entran al catálogo del gemelo; las demás se guardan pero no se usan." },
  { campo: "anio_programacion", tipo: "entero", obligatorio: false, valores: "AAAA", ejemplo: "2026", comentario: "2025 es la calibración y 2026 la evaluación temporal. Vacío se toma del año de fecha_programacion." },
];
export const COLUMNAS = CAMPOS.map(c => c.campo);
export const MAX_FILAS = 50000;

/** Tres filas reales del caso 2025 y una de ejemplo de 2026: la plantilla descargable. */
export const FILAS_EJEMPLO: string[][] = [
  ["OT-26000001", "2026-03-02 09:30:44", "ENERES", "NUEVO", "ALEGA", "MEDELLÍN", "METROPOLITANA SUR", "URBANO", "REDES", "7", "2026-03-11 09:30:44", "0", "VIABLE", "MEDIA", "115", "2026-03-05", "4", "A_TIEMPO", "55", "1", "2026"],
  ["OT-26000002", "2026-03-02 11:25:27", "ENEMRT", "NUEVO", "AMRTR", "SAN JERÓNIMO", "OCCIDENTE", "RURAL", "MEDIDA_ESPECIAL", "14", "2026-03-20 11:25:27", "0", "VIABLE", "BAJA", "110", "2026-03-05", "11", "A_TIEMPO", "38", "1", "2026"],
  ["OT-26000003", "2026-02-20 07:47:56", "ENERES", "NUEVO", "ALEGA", "SAN ROQUE", "NORDESTE", "RURAL", "REDES", "10", "2026-03-06 07:47:56", "0", "VIABLE", "MEDIA", "135", "2026-03-05", "-1", "VENCIDO", "63", "1", "2026"],
  ["OT-26000004", "2026-03-03 15:10:00", "ENEPRE", "NUEVO", "INPRE", "URAMITA ANT", "OCCIDENTE", "URBANO", "INFRAESTRUCTURA", "13", "2026-03-20 15:10:00", "0", "TEMPORALMENTE_NO_VIABLE", "MEDIA", "145", "2026-03-05", "9", "A_TIEMPO", "55", "0", "2026"],
];

const csvCell = (v: string) => (/[",\n\r;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
/** CSV de la plantilla (con BOM para que Excel respete los tildes). */
export function plantillaCsv(): string {
  return "﻿" + [COLUMNAS, ...FILAS_EJEMPLO].map(f => f.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Lector de CSV con comillas, BOM y separador coma o punto y coma (Excel en español). */
export function leerCsv(texto: string): { cabecera: string[]; filas: string[][]; separador: string } {
  const t = texto.replace(/^﻿/, "");
  const primera = t.split(/\r?\n/, 1)[0] ?? "";
  const separador = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = []; let fila: string[] = [], cel = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cel += '"'; i++ } else q = false } else cel += c }
    else if (c === '"') q = true;
    else if (c === separador) { fila.push(cel); cel = "" }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fila.push(cel); cel = ""; if (fila.some(x => x.trim() !== "")) filas.push(fila); fila = [] }
    else cel += c;
  }
  fila.push(cel); if (fila.some(x => x.trim() !== "")) filas.push(fila);
  const [cabecera = [], ...datos] = filas;
  return { cabecera: cabecera.map(x => x.trim()), filas: datos, separador };
}

/** Una OT ya validada y normalizada (fechas en forma canónica, texto en mayúsculas). */
export interface OtFila {
  id_ot: string; fecha_hora_recibo: string; producto: string; tipo_trabajo: string; actividad: string; municipio: string; subzona: string;
  tipo_direccion: string; especialidad_requerida: string; dias_ans_pactados: number; fecha_limite_ans_vigente: string | null; ans_reprogramado: number;
  viabilidad_inicial: string; complejidad_sintetica: string; tiempo_target_min: number; fecha_programacion: string; dias_restantes_ans: number;
  estado_ans_programacion: string; prioridad_proxy_0_100: number; apta_programacion: number; anio_programacion: number;
}
export interface ErrorFila { fila: number; id: string; campo: string; mensaje: string }
export interface Resultado {
  cabeceraOk: boolean; faltantes: string[]; sobrantes: string[]; separador: string;
  leidas: number; validas: OtFila[]; errores: ErrorFila[]; filasConError: number; repetidasEnArchivo: number; aptas: number; noAptas: number; avisos: string[];
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Acepta «AAAA-MM-DD», «AAAA-MM-DD HH:MM[:SS]» y la «T» de ISO; devuelve la forma canónica o null. */
function fecha(v: string, conHora: boolean): string | null {
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/);
  if (!m) return null;
  const [y, mo, d, h = "0", mi = "0", s = "0"] = m.slice(1);
  const dt = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d || +h > 23 || +mi > 59 || +s > 59) return null;
  const dia = `${y}-${mo}-${d}`;
  return conHora ? `${dia} ${pad(+h)}:${pad(+mi)}:${pad(+s)}` : dia;
}
const entero = (v: string): number | null => (/^[+-]?\d+(\.0+)?$/.test(v.trim().replace("−", "-")) ? Math.round(Number(v.trim().replace("−", "-"))) : null);

export function validarCsv(texto: string, idsYaCargados: ReadonlySet<string> = new Set()): Resultado {
  const { cabecera, filas, separador } = leerCsv(texto);
  const idx = new Map(cabecera.map((c, i) => [c, i] as const));
  const faltantes = COLUMNAS.filter(c => !idx.has(c)), sobrantes = cabecera.filter(c => c && !COLUMNAS.includes(c));
  const r: Resultado = { cabeceraOk: faltantes.length === 0, faltantes, sobrantes, separador, leidas: filas.length, validas: [], errores: [], filasConError: 0, repetidasEnArchivo: 0, aptas: 0, noAptas: 0, avisos: [] };
  if (!r.cabeceraOk) return r;
  if (filas.length > MAX_FILAS) { r.cabeceraOk = false; r.avisos.push(`El archivo tiene ${filas.length} filas y el máximo por carga es ${MAX_FILAS}. Divídalo en varios.`); return r }
  if (sobrantes.length) r.avisos.push(`Se ignoran las columnas que no hacen parte del formato: ${sobrantes.join(", ")}.`);
  const vistos = new Set<string>();
  filas.forEach((f, n) => {
    const get = (c: string) => (f[idx.get(c)!] ?? "").trim();
    const fila = n + 2, errs: ErrorFila[] = [], id = get("id_ot");
    const err = (campo: string, mensaje: string) => errs.push({ fila, id, campo, mensaje });
    const cat = (c: string, ok: readonly string[]) => { const v = get(c).toUpperCase().replace(/\s+/g, " "); if (!ok.includes(v)) err(c, `«${get(c) || "vacío"}» no es válido; use: ${ok.join(", ")}`); return v };
    const num = (c: string, min: number, max: number, vacioOk = false, defecto = 0) => {
      const raw = get(c); if (raw === "" && vacioOk) return defecto;
      const v = entero(raw); if (v === null || v < min || v > max) { err(c, `«${raw || "vacío"}» debe ser un entero entre ${min} y ${max}`); return defecto } return v;
    };
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(id)) err("id_ot", "obligatorio: 3 a 40 caracteres (letras, números, «-» o «_»)");
    const recibo = fecha(get("fecha_hora_recibo"), true); if (!recibo) err("fecha_hora_recibo", "use AAAA-MM-DD HH:MM:SS");
    const prog = fecha(get("fecha_programacion"), false); if (!prog) err("fecha_programacion", "use AAAA-MM-DD");
    if (recibo && prog && prog < recibo.slice(0, 10)) err("fecha_programacion", "no puede ser anterior a la fecha de recibo");
    const limRaw = get("fecha_limite_ans_vigente"), lim = limRaw === "" ? null : fecha(limRaw, true); if (limRaw !== "" && !lim) err("fecha_limite_ans_vigente", "use AAAA-MM-DD HH:MM:SS o déjela vacía");
    const municipio = get("municipio").toUpperCase().replace(/\s+/g, " "); if (!municipio || municipio.length > 60) err("municipio", "obligatorio (hasta 60 caracteres)");
    const subzona = cat("subzona", SUBZONAS), dir = cat("tipo_direccion", DIRECCIONES), esp = cat("especialidad_requerida", ESPECIALIDADES);
    const via = cat("viabilidad_inicial", VIABILIDADES), comp = cat("complejidad_sintetica", COMPLEJIDADES);
    const estRaw = get("estado_ans_programacion").toUpperCase(), est = estRaw === "" ? "" : cat("estado_ans_programacion", ESTADOS_ANS);
    const ansDias = num("dias_ans_pactados", 1, 60), tg = num("tiempo_target_min", 1, 540), dr = num("dias_restantes_ans", -30, 60), pr = num("prioridad_proxy_0_100", 0, 100);
    const rep = num("ans_reprogramado", 0, 1, true, 0), apta = num("apta_programacion", 0, 1);
    const anio = num("anio_programacion", 2000, 2100, true, prog ? +prog.slice(0, 4) : 0);
    if (apta === 1 && via !== "VIABLE" && VIABILIDADES.includes(via as any)) err("apta_programacion", "solo puede ser 1 si viabilidad_inicial es VIABLE");
    const txt = (c: string) => get(c).toUpperCase().slice(0, 40);
    if (id && vistos.has(id)) { r.repetidasEnArchivo++; return }
    if (id) vistos.add(id);
    if (errs.length) { r.filasConError++; r.errores.push(...errs); return }
    r.validas.push({ id_ot: id, fecha_hora_recibo: recibo!, producto: txt("producto"), tipo_trabajo: txt("tipo_trabajo"), actividad: txt("actividad"), municipio, subzona, tipo_direccion: dir,
      especialidad_requerida: esp, dias_ans_pactados: ansDias, fecha_limite_ans_vigente: lim, ans_reprogramado: rep, viabilidad_inicial: via, complejidad_sintetica: comp, tiempo_target_min: tg,
      fecha_programacion: prog!, dias_restantes_ans: dr, estado_ans_programacion: est, prioridad_proxy_0_100: pr, apta_programacion: apta, anio_programacion: anio });
    apta === 1 ? r.aptas++ : r.noAptas++;
  });
  if (r.repetidasEnArchivo) r.avisos.push(`${r.repetidasEnArchivo} fila(s) repetían un id_ot del mismo archivo y se omiten (queda la primera).`);
  const ya = r.validas.filter(v => idsYaCargados.has(v.id_ot)).length;
  if (ya) r.avisos.push(`${ya} OT ya estaban cargadas y no se volverán a registrar.`);
  return r;
}

/* ---------- Paso de una OT cargada a una entrada del catálogo del gemelo ---------- */

/** Velocidad de traslado (km/min) por tipo de dirección, la misma de la calibración 2025 (codigo/calib.py, `vel`). */
export const VEL: Record<string, number> = { URBANO: 0.496, RURAL: 0.631 };
/** Media y desviación del log(tiempo real / planeado) por complejidad (calibración 2025, Tabla 5 del informe). */
export const SERV: Record<string, [number, number]> = { ALTA: [0.1509, 0.2804], MEDIA: [0.0255, 0.2764], BAJA: [-0.0895, 0.2781] };

export interface RefDesp { mun: Map<string, number>; sub: Map<string, number>; global: number }
/** Desplazamiento esperado de referencia: promedio del catálogo por municipio y tipo de dirección, con respaldo por subzona. */
export function construirRefs(filas: { municipio: string; subzona: string; vel: number; de: number }[]): RefDesp {
  const tipo = (v: number) => (Math.abs(v - VEL.RURAL) < Math.abs(v - VEL.URBANO) ? "RURAL" : "URBANO");
  const a = new Map<string, [number, number]>(), b = new Map<string, [number, number]>(); let s = 0, n = 0;
  const add = (m: Map<string, [number, number]>, k: string, x: number) => { const p = m.get(k) ?? [0, 0]; p[0] += x; p[1]++; m.set(k, p) };
  for (const f of filas) { const t = tipo(f.vel); add(a, f.municipio + "|" + t, f.de); add(b, f.subzona + "|" + t, f.de); s += f.de; n++ }
  const mun = new Map<string, number>(), sub = new Map<string, number>();
  a.forEach(([x, c], k) => mun.set(k, x / c)); b.forEach(([x, c], k) => sub.set(k, x / c));
  return { mun, sub, global: n ? s / n : 60 };
}
export interface EntradaCatalogo { id_ot: string; municipio: string; esp: number; sub: number; pr: number; tg: number; de: number; mu: number; sd: number; vel: number; dr: number; ro: number }
const dias = (ms: number) => ms / 86400000;
/** Convierte una OT cargada en los campos que usa el motor (`pool`). Solo para filas aptas. */
export function aEntrada(o: OtFila, refs: RefDesp): EntradaCatalogo {
  const de = refs.mun.get(o.municipio + "|" + o.tipo_direccion) ?? refs.sub.get(o.subzona + "|" + o.tipo_direccion) ?? refs.global;
  const rec = Date.parse(o.fecha_hora_recibo.replace(" ", "T") + "Z"), prog = Date.parse(o.fecha_programacion + "T00:00:00Z");
  const [mu, sd] = SERV[o.complejidad_sintetica] ?? SERV.MEDIA;
  return { id_ot: o.id_ot, municipio: o.municipio, esp: (ESPECIALIDADES as readonly string[]).indexOf(o.especialidad_requerida), sub: (SUBZONAS as readonly string[]).indexOf(o.subzona),
    pr: o.prioridad_proxy_0_100, tg: o.tiempo_target_min, de: +de.toFixed(1), mu, sd, vel: VEL[o.tipo_direccion] ?? VEL.URBANO, dr: o.dias_restantes_ans, ro: +Math.max(0, dias(prog - rec)).toFixed(2) };
}

/* Anchos de columna de las tablas de la sección «Cargar OT» (diseño fijo: no cambian de una carga a otra). Un solo `null` = columna que toma el resto. */
export const COLS_CAMPOS = [215, 105, 100, 240, 175, null] as const;
export const COLS_PREVIA = [130, 160, null, 160, 150, 100, 90, 90, 70] as const;
export const COLS_ERRORES = [70, 130, 200, null] as const;
export const COLS_LOTES = [60, 150, null, 80, 80, 90, 80, 110] as const;
export const COLS_MAPEO = [230, 250, null] as const;
