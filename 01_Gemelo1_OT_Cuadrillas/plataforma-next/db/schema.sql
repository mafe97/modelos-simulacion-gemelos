-- Esquema de Cuadriga (PostgreSQL 16)
DROP TABLE IF EXISTS semanas_mc, operacion_gemelo, ot_catalogo, cuadrillas, parametros, resultados_ref,
  documentos, glosario, bitacora, decisiones, validaciones, simulaciones CASCADE;

-- 7.000 filas: 1.000 semanas pareadas (rep) x 7 reglas. Base de toda la estadística de la sección Comparación.
CREATE TABLE semanas_mc (
  rep int NOT NULL, regla text NOT NULL,
  completadas numeric, completadas_tarde numeric, abiertas numeric, abiertas_vencidas numeric,
  incumpl double precision NOT NULL, min_servicio double precision, min_desplaz double precision, km double precision,
  costo double precision, costo_por_ot double precision, visitas numeric, fallos numeric, incidentes numeric,
  min_extra double precision, ayudas numeric, utilizacion double precision,
  PRIMARY KEY (rep, regla)
);
CREATE INDEX semanas_mc_regla ON semanas_mc (regla);

-- Operación diaria del gemelo vs reglas fijas (4 modos x 6 realidades x 20 días)
CREATE TABLE operacion_gemelo (
  modo text NOT NULL, realidad int NOT NULL, dia int NOT NULL, regla text, elegida text,
  completadas numeric, completadas_tarde numeric, abiertas numeric, abiertas_vencidas numeric,
  incumpl double precision, costo double precision, costo_por_ot double precision,
  PRIMARY KEY (modo, realidad, dia)
);

-- Catálogo de OT calibrado con el caso 2025 (muestra el gemelo para generar llegadas)
CREATE TABLE ot_catalogo (
  i int PRIMARY KEY, municipio text NOT NULL, especialidad smallint NOT NULL, subzona smallint NOT NULL,
  prioridad double precision, tg double precision, de double precision, mu double precision, sd double precision, vel double precision, dr double precision, ro double precision
);

CREATE TABLE cuadrillas (
  id text PRIMARY KEY, especialidad smallint NOT NULL, subzona smallint NOT NULL,
  tarifa_hora double precision NOT NULL, tarifa_km double precision NOT NULL
);

-- Parámetros del gemelo (tasas de llegada, costos, matriz de traslado, tabla de urgencia difusa...) en JSONB
CREATE TABLE parametros (clave text PRIMARY KEY, valor jsonb NOT NULL);

-- Resultados de referencia del taller (recursos, validación 2026, sincronización, ...)
CREATE TABLE resultados_ref (clave text PRIMARY KEY, datos jsonb NOT NULL);

CREATE TABLE documentos (slug text PRIMARY KEY, titulo text NOT NULL, orden int NOT NULL, html text NOT NULL);
CREATE TABLE glosario (termino text PRIMARY KEY, definicion text NOT NULL);

-- Datos que escribe la plataforma
CREATE TABLE simulaciones (
  id serial PRIMARY KEY, creada timestamptz DEFAULT now(), semilla int, dias int, regla text, cuadrillas int,
  jornada int, deuda_ans int, incumplimiento real, costo_total double precision, terminadas int, resumen jsonb
);
CREATE TABLE validaciones (
  id serial PRIMARY KEY, creada timestamptz DEFAULT now(), simulacion_id int REFERENCES simulaciones(id) ON DELETE SET NULL,
  dia0 int, horizonte int, decision text, predicho real, p10 real, p90 real, observado real, dentro boolean
);
CREATE TABLE decisiones (
  id serial PRIMARY KEY, creada timestamptz DEFAULT now(), titulo text NOT NULL, regla text, fuente text,
  meta real, tope_costo real, pesos jsonb, informe text NOT NULL
);
CREATE TABLE bitacora (
  id serial PRIMARY KEY, creada timestamptz DEFAULT now(), tipo text NOT NULL DEFAULT 'nota', texto text NOT NULL
);

-- Mensajes de la sección «Contáctenos». No se borra al recargar los datos (ver DROP arriba).
CREATE TABLE IF NOT EXISTS contactos (
  id serial PRIMARY KEY, creada timestamptz DEFAULT now(),
  nombre text NOT NULL, correo text NOT NULL, organizacion text, mensaje text NOT NULL
);

-- OT que el usuario sube por CSV en la sección «Cargar OT». No se borran al recargar los datos (no están en el DROP de arriba).
-- Mismo DDL que lib/ot-db.ts (las rutas /api/ot lo ejecutan solas si las tablas faltan).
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
CREATE INDEX IF NOT EXISTS ot_cargadas_lote ON ot_cargadas (lote);
