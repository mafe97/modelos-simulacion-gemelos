# Taller Final · Gemelos digitales (Modelos y Simulación)

- `TallerFinal_Gemelo_Cuadrillas_Caos.ipynb`: Gemelo 1 (programación de cuadrillas) y teoría del caos. Necesita los CSV del taller en `data/`.
- `TallerFinal_Gemelo2_Clima_Aire.ipynb`: Gemelo 2 (calidad del aire y clima, SIATA 2017). Necesita la carpeta `Dataset/` del repositorio `eda_analysis_dataset_kaggle`.
- `TallerFinal_Gemelos_Digitales.docx`: informe con metodología, resultados y bibliografía.
- `gemelo_cuadrillas_offline.html`: gemelo interactivo, abre sin conexión.
- `gemelo_clima.html`: gemelo del aire con **mapa de calor por zonas** (croquis, IDW), pronóstico, alertas y optimizador OR-Tools; abre sin conexión (solo las tipografías necesitan red).
- `BITACORA_KANBAN.md`: bitácora de entregables.
- Código: `calib.py`, `fuzzy_ot.py`, `twin_core.py`, `load_aire.py`, `clima_core.py`; los notebooks se regeneran con `build_nb3.py` y `build_nb_clima.py`.

## Novedades: GeoPandas y Google OR-Tools
- Mapa de calor por zonas (cuaderno del clima, sección B7): `prepara_mapa.py`, `mapa_estatico.py`. QGIS es una aplicación de escritorio; se usó la misma pila (GDAL/GEOS/PROJ) con GeoPandas, Shapely y PyProj. El río es un croquis esquemático.
- OR-Tools en el Gemelo 1 (sección A8): `ortools_opt.py` (regla `ORTOOLS` en `twin_core.py`), resultados de 120 semanas en `ortools_semanas.csv`.
- OR-Tools en el Gemelo 2 (sección B8): `ortools_clima.py`, resultados en `ortools_clima.json`.
- Dependencias: `pip install ortools geopandas shapely pyproj openpyxl xlrd`. El mapa descarga una vez los límites municipales (`mpio.geojson`, DANE 2018).

## Plataforma Next.js + PostgreSQL
Carpeta `gemelo-ot-next/` (instrucciones en su README: `docker compose up -d`, `npm install`, `npm run db:seed`, `npm run dev`). La versión sin servidor está en `plataforma-html/`.
