# Cuadriga · Next.js + Tailwind CSS + PostgreSQL

Gemelo digital de la programación de cuadrillas para órdenes de trabajo (Modelos y Simulación).
Siete secciones, en español y con tema claro/oscuro: **Demo** (operación, gemelo, experimentos y **rutas entre OT y turnos**), **Ciudad en vivo** (la jornada como ciudad isométrica), **Comparación** (estadística y gráficos),
**Tablero de decisión**, **Guía** (uso paso a paso, validación y glosario), **Historial** (lo guardado en la base) y **Contáctenos**.

### Rutas entre OT y turnos (Demo → D)
Para cada cuadrilla y día muestra la secuencia de OT que recorrió (hora de llegada, municipio, traslado, km, servicio, salida, estado) y su turno: sale a las 06:30, los primeros 540 min son la jornada nominal y lo posterior es hora extra. Sale del registro de visitas del motor (`lib/engine.ts`); la lógica está en `lib/rutas.ts` y la pantalla en `components/rutas.tsx`. Son las rutas que resultan del despacho, no un ruteo optimizado. Prueba: `npm test`.

### Ciudad en vivo (`/ciudad`, en el menú Demo)
La misma operación animada sobre un plano isométrico dibujado en canvas: cada **distrito** es una subzona con su **base**, cada **edificio con letrero** es un municipio con OT (más lejos de la base cuanto mayor su desplazamiento base) y cada **camioneta** es una cuadrilla del color de su especialidad, con dos operarios. «Simular el día» avanza la misma realidad del Demo (con su regla y su jornada) y reproduce el registro de visitas del motor: salida a las 06:30, traslado por las calles, servicio, visitas fallidas, apoyos entre subzonas y horas extra. Los marcadores muestran las OT pendientes por municipio con su urgencia; al hacer clic en una camioneta, un edificio o una base se ve su ruta, sus OT o sus cuadrillas, y la bitácora narra la jornada. Son ilustrativos el plano, el trazado por las calles, el regreso a la base, la hora de aparición de las OT nuevas y el tráfico de fondo. Plano y línea de tiempo en `lib/ciudad.ts` (módulo plano, probado con `npm test`), dibujo en `components/ciudad-dibujo.ts` y pantalla en `components/ciudad.tsx`.

## Arquitectura

| Capa | Qué hace |
|---|---|
| **PostgreSQL 16** | `semanas_mc` (1.000 semanas × 7 reglas), `operacion_gemelo`, `ot_catalogo` (11.153 OT calibradas), `cuadrillas`, `parametros` (JSONB), `resultados_ref`, `documentos`, `glosario`; y las que escribe la app: `simulaciones`, `validaciones`, `decisiones`, `bitacora`. |
| **Next.js 14 (App Router)** | Páginas de servidor para Comparación, Tablero y Guía; rutas `app/api/*` para el gemelo, estadística, glosario e historial. |
| **Estadística en SQL** | `lib/stats.ts`: percentiles (`percentile_cont`), histogramas (`width_bucket`), diferencias pareadas frente a FIFO con IC 95 %, d<sub>z</sub> y % de semanas mejores. |
| **Motor del gemelo** | `lib/engine.ts` (TypeScript, corre en el navegador): llegadas, despacho diario, apoyo entre subzonas, experimentos con números aleatorios comunes y laboratorio en vivo. |
| **Tailwind CSS** | Tokens de color por variables CSS (claro/oscuro/sistema) en `app/globals.css` y `tailwind.config.ts`. |

## Puesta en marcha

```bash
# 1. Base de datos (Docker) o un PostgreSQL propio
docker compose up -d          # crea gemelo_ot en el puerto 5433
cp .env.example .env.local    # ajuste DATABASE_URL si usa otro servidor

# 2. Dependencias, esquema y datos
npm install
npm run db:seed               # crea tablas y carga CSV/JSON de /data

# 3. Ejecutar
npm run dev                   # http://localhost:3000
# producción: npm run build && npm start
```

## API

`GET /api/twin` · `GET /api/stats` · `GET /api/glosario?q=` · `GET|POST /api/simulaciones` · `GET|POST /api/decisiones` · `GET|POST|DELETE /api/bitacora` · `GET /api/historial`

## Notas

- Los datos son sintéticos, calibrados con el caso 2025 y validados con 2026 (ver Documentos → Validación y límites).
- La recomendación del tablero depende del estado actual de la demo; con la fuente «1.000 semanas» es la evidencia estadística general.
