# Taller Final · Gemelos digitales (Modelos y Simulación)

Entrega: **25 de noviembre de 2026**. Bitácora de tareas en las *Issues* del repositorio (etiquetas `Por hacer`, `En progreso`, `Hecho`; hito "Entrega Taller Final") y en `BITACORA_KANBAN.md`.

## Contenido

| Archivo | Qué es |
|---|---|
| `TallerFinal_Gemelo_Cuadrillas_Caos.ipynb` | Gemelo 1: programación de cuadrillas (FIFO, aleatoria, vencimiento, menor duración, menor holgura, difusa y regla optimizada con desplazamiento y cuadrillas disponibles) + punto opcional de teoría del caos |
| `TallerFinal_Gemelo2_Clima_Aire.ipynb` | Gemelo 2: calidad del aire y clima, red SIATA 2017 (validación del dataset, pronóstico por escenarios, alertas y contingencia) |
| `TallerFinal_Gemelos_Digitales.docx` | Informe con metodología, cómo se modeló cada variable, resultados, conclusiones y bibliografía |
| `gemelo_cuadrillas_offline.html` | Gemelo interactivo de cuadrillas (abre sin conexión) |
| `informe.md` | Fuente del informe |
| `figs/`, `figs_clima/` | Figuras de los notebooks |
| `*.csv`, `*.json` | Tablas y resultados exportados |
| `data/` | CSV de órdenes de trabajo de los Talleres 1 y 2 |

## Código

- `calib.py`, `fuzzy_ot.py`: calibración y sistema difuso heredados del Taller 2.
- `twin_core.py`: motor del gemelo de cuadrillas (realidad, sincronización, experimentos con números aleatorios comunes).
- `load_aire.py`, `clima_core.py`: lectura, validación y modelo del gemelo de aire.
- `build_nb3.py`, `build_nb_clima.py`: regeneran los notebooks.

## Cómo reproducir

```bash
pip install numpy pandas scipy matplotlib nbformat nbconvert openpyxl xlrd
python build_nb3.py          # Gemelo 1 + caos (usa data/)
python build_nb_clima.py     # Gemelo 2 (usa Dataset/)
```

El Gemelo 2 necesita la carpeta `Dataset/` del repositorio `mafe97/eda_analysis_dataset_kaggle` (curso ET0203) copiada en la raíz de este repositorio o junto a él. Las semillas aleatorias están fijas y documentadas en los notebooks.

## Plataforma Next.js + PostgreSQL
Carpeta `gemelo-ot-next/` (ver su README). La versión sin servidor está en `plataforma-html/`.
