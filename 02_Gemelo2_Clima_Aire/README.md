# Gemelo 2 · Clima y calidad del aire (Valle de Aburrá, SIATA 2017)

- `TallerFinal_Gemelo2_Clima_Aire.ipynb`: validación del dataset (B1), modelo (B2 a B3), operación y sincronización (B4), alertas (B5), contingencia (B6), mapa de calor (B7) y OR-Tools (B8).
- `codigo/`: `load_aire.py`, `clima_core.py`, `prepara_mapa.py`, `mapa_estatico.py`, `ortools_clima.py`, `rutas.py` y los scripts que regeneran el notebook y el tablero web (`genera_web.py` con `plantilla_gemelo_clima.html`; `test_web.py` lo comprueba).
- `resultados/`: JSON y CSV de resultados, datos del mapa (`mapa_data.json`), datos del tablero (`html_data.json`) y capa de municipios.
- `figs_clima/`: figuras, incluido el mapa de calor (`b7`), la frontera de OR-Tools (`b8`) y una captura del tablero (`tablero_web.jpg`).
- `web/gemelo_clima.html` (+ `web/vendor/plotly.min.js`): tablero interactivo con el mapa de calor sobre el mapa de calles, perfiles de la selección, pronóstico, umbral de alerta ajustable, calendario, optimizador y errores del modelo. Abre con doble clic; sin conexión funciona todo menos el mapa base. `python codigo/genera_web.py` lo regenera y copia a `docs/` (GitHub Pages).
- Necesita la carpeta `Dataset/` de SIATA para volver a ejecutar el notebook. Los scripts la buscan con `codigo/rutas.py`: primero en la variable de entorno `SIATA_DATASET` y luego en `Dataset/` o en el repositorio `eda_analysis_dataset_kaggle` clonado junto a este.
