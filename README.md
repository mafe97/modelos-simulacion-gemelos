# Taller Final · Gemelos digitales (Modelos y Simulación)

Institución Universitaria Pascual Bravo · Docente: Miguel A. Becerra, PhD · **Entrega: 25 de noviembre de 2026**

## Tablero interactivo del Gemelo 2

![Tablero del gemelo de calidad del aire: mapa de calor en vista Relieve y Explorador de zonas](02_Gemelo2_Clima_Aire/figs_clima/tablero_web.jpg)

[`docs/index.html`](docs/index.html) (copia de [`02_Gemelo2_Clima_Aire/web/gemelo_clima.html`](02_Gemelo2_Clima_Aire/web/gemelo_clima.html)) es el gemelo del aire en el navegador, listo para GitHub Pages (rama `main`, carpeta `/docs`):

- **Mapa de calor IDW sobre el mapa de calles** (Plotly, como el tablero de SECOP II), con mapa base gris de Esri u OpenStreetMap, por municipio o por estación, recorridos animados por hora y por mes, contingencia global y planes de OR-Tools pintados sobre el mapa.
- **Relieve y Explorador de zonas:** vista Relieve (superficie IDW sobre los municipios, también en modo Calles) y un Explorador con vistas enlazadas en ECharts (ranking de municipios, reloj de 24 horas y estaciones en paralelo) que se mueven con la hora, el mes, el tipo de día y el plan de contingencia del mapa.
- **Selección enlazada:** un clic en un municipio o una estación ajusta la lectura zonal, el perfil horario, la huella mes × hora y el pronóstico de esa estación.
- **Umbral de alerta ajustable:** p* y los costos de falsa alarma y episodio no avisado recalculan aciertos, CSI, costo, curva ROC y calendario (con p* = 0,20 da los 113 / 116 / 22 del cuaderno).
- **Optimizador:** prueba los 4⁸ = 65.536 planes para cualquier presupuesto, coincide con CP-SAT y deja armar un plan propio para compararlo con el óptimo.
- **Enlace compartible:** la vista (filtros, selección, umbral, presupuesto) queda en la URL.

## Qué es el entregable

El Taller Final pide construir **gemelos digitales** (sistema identificado + datos actualizados + modelo validado para una decisión) y sustentarlos. El entregable está formado por:

1. **Gemelo 1: programación de cuadrillas de OT** (continuación de los Talleres 1 y 2), con línea base FIFO y aleatoria.
2. **Gemelo 2: tema libre, clima y calidad del aire** (Valle de Aburrá, SIATA 2017).
3. **Teoría del caos** (punto opcional).
4. **Notebooks ejecutados** y **plataformas web** (este repositorio). El informe, la bitácora y la presentación de la entrega se conservan fuera del repositorio.
5. Complementos pedidos por el docente: mapa de calor por zonas y **Google OR-Tools** en los dos gemelos.

## Dónde está cada punto

| Punto del taller | Carpeta / archivo |
|---|---|
| Gemelo 1: sincronización, experimentos y decisión | `01_Gemelo1_OT_Cuadrillas/` · notebook, secciones A2 y A5 |
| Línea base FIFO y aleatoria + regla optimizada (desplazamiento y cuadrillas disponibles) | notebook 01, secciones A3 y A4 · `resultados/grid_optimizada.csv`, `resultados/tabla_reglas.csv` |
| Cómo se modeló cada variable | notebook 01, sección A1 · `resultados/tabla_variables.csv` |
| Validación con datos no usados (2026) | notebook 01, sección A7 · `resultados/validacion_2026.csv` |
| Optimización con Google OR-Tools (cuadrillas) | notebook 01, sección A8 · `codigo/ortools_opt.py` · `resultados/ortools_semanas.csv` |
| Gemelo 2: validación del dataset y gemelo del aire | `02_Gemelo2_Clima_Aire/` · notebook, secciones B1 a B6 · `resultados/validacion_dataset_aire.csv` |
| Mapa de calor por zonas (croquis, GeoPandas) | notebook 02, sección B7 · `web/gemelo_clima.html` |
| Optimización con Google OR-Tools (contingencia) | notebook 02, sección B8 · `codigo/ortools_clima.py` · `resultados/ortools_clima.json` |
| Teoría del caos (Lorenz, mapa logístico, efecto mariposa) | `03_Teoria_del_Caos/` (el código está en el notebook 01, parte C) |
| Gemelo 1: rutas entre OT y turnos (secuencia de OT por cuadrilla, turno de 06:30 y horas extra) | `01_.../plataforma-next/` · Demo → D. Rutas y turnos |
| Gemelo 1: Cargar OT (subir un CSV con el formato del taller y alimentar el demo) | `01_.../plataforma-next/` · Cargar OT (`/cargar`) · README de la plataforma |
| Gemelo 1: Ciudad en vivo (la jornada animada como ciudad isométrica: camionetas, OT, edificios y operarios) | `01_.../plataforma-next/` · Demo → Ciudad en vivo (`/ciudad`) |
| Gemelo interactivo / plataforma web | `01_.../web/`, `01_.../plataforma-next/`, `02_.../web/` y `docs/` (GitHub Pages) |

## Estructura

```
01_Gemelo1_OT_Cuadrillas/   notebook, codigo/, data/, resultados/, figs/, web/, plataforma-next/
02_Gemelo2_Clima_Aire/      notebook, codigo/, resultados/, figs_clima/, web/
03_Teoria_del_Caos/         figuras y guía de lectura
docs/                       sitio de GitHub Pages: tablero del Gemelo 2 (lo genera genera_web.py)
```

## Cómo ejecutar

- Notebooks: `pip install ortools geopandas shapely pyproj openpyxl xlrd scipy pandas matplotlib jupyter` y abrir cada notebook desde **su propia carpeta**. El del Gemelo 1 usa `data/`; el del clima necesita la carpeta `Dataset/` de SIATA (repositorio `eda_analysis_dataset_kaggle`) y descarga una vez los límites municipales del DANE.
- **En Google Colab:** Colab solo abre el `.ipynb`, no la carpeta `data/`. Al ejecutar la primera celda del Gemelo 1 aparece un botón para subir los 7 CSV de `01_Gemelo1_OT_Cuadrillas/data/` (también se pueden subir antes a `/content/data`). Las celdas son Python: no se pegan en una terminal bash.
- Páginas `web/*.html`: doble clic, sin servidor. El tablero del clima necesita su carpeta `vendor/` (Plotly) al lado.
- Tablero del clima: `pip install pyproj numpy` y `python 02_Gemelo2_Clima_Aire/codigo/genera_web.py` regenera `web/gemelo_clima.html` y `docs/` desde `resultados/` (la plantilla es `codigo/plantilla_gemelo_clima.html`); `python 02_Gemelo2_Clima_Aire/codigo/test_web.py` comprueba las páginas.
- Plataforma Next.js + PostgreSQL: ver `01_Gemelo1_OT_Cuadrillas/plataforma-next/README.md`.

## Autoría y licencia

**Autora del código:** María Fernanda Holguín. El código fuente de este repositorio (notebooks, scripts de `codigo/`, la plataforma Cuadriga, el tablero del clima y las pruebas) se publica bajo la **licencia MIT** (ver [`LICENSE`](LICENSE)): puede usarlo, modificarlo y distribuirlo conservando el aviso de derechos de autor.

Para citarlo, GitHub ofrece el botón *Cite this repository* a partir de [`CITATION.cff`](CITATION.cff).

La licencia cubre **solo el código**. No cubre los datos del caso del curso (archivos 01 a 08) ni los de SIATA y el DANE, que pertenecen a sus propietarios. Las capas base del mapa son de Esri y OpenStreetMap y conservan su atribución.

## Advertencias

Los resultados del Gemelo 1 son simulados con datos sintéticos pedagógicos. Los del Gemelo 2 usan mediciones reales de 2017. Los costos del optimizador de contingencia son ilustrativos. El mapa usa límites municipales simplificados; el mapa base de calles (Esri u OpenStreetMap) necesita conexión, y sin ella se ve el croquis con un río esquemático.
