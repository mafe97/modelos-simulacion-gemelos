# Gemelo 2 · Clima y calidad del aire (Valle de Aburrá, SIATA 2017)

- `TallerFinal_Gemelo2_Clima_Aire.ipynb`: validación del dataset (B1), modelo (B2 a B3), operación y sincronización (B4), alertas (B5), contingencia (B6), mapa de calor (B7) y OR-Tools (B8).
- `codigo/`: `load_aire.py`, `clima_core.py`, `prepara_mapa.py`, `mapa_estatico.py`, `ortools_clima.py` y los scripts que regeneran el notebook y el HTML.
- `resultados/`: JSON y CSV de resultados, datos del mapa y capa de municipios.
- `figs_clima/`: figuras, incluido el mapa de calor (`b7`) y la frontera de OR-Tools (`b8`).
- `web/gemelo_clima.html`: mapa de calor por zonas, pronóstico, alertas y optimizador; funciona sin conexión.
- Necesita la carpeta `Dataset/` de SIATA para volver a ejecutar el notebook. Los scripts la buscan con `codigo/rutas.py`: primero en la variable de entorno `SIATA_DATASET` y luego en `Dataset/` o en el repositorio `eda_analysis_dataset_kaggle` clonado junto a este.
