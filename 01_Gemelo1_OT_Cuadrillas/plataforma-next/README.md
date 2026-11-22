# Plataforma Gemelo de OT · Next.js + Tailwind CSS + PostgreSQL

Gemelo digital de la programación de cuadrillas para órdenes de trabajo (Taller Final · Modelos y Simulación).
Cinco secciones, en español y con tema claro/oscuro: **Simulador**, **Comparación** (estadística y gráficos),
**Tablero de decisión**, **Documentos** (guía, guion de sustentación y glosario) e **Historial** (lo guardado en la base).

## Arquitectura

| Capa | Qué hace |
|---|---|
| **PostgreSQL 16** | `semanas_mc` (1.000 semanas × 7 reglas), `operacion_gemelo`, `ot_catalogo` (11.153 OT calibradas), `cuadrillas`, `parametros` (JSONB), `resultados_ref`, `documentos`, `glosario`; y las que escribe la app: `simulaciones`, `validaciones`, `decisiones`, `bitacora`. |
| **Next.js 14 (App Router)** | Páginas de servidor para Comparación, Tablero y Documentos; rutas `app/api/*` para el gemelo, estadística, glosario e historial. |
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
- La recomendación del tablero depende del estado actual del simulador; con la fuente «1.000 semanas» es la evidencia estadística general.
