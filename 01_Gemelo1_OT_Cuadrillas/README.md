# Gemelo 1 · Programación de cuadrillas de OT

- `TallerFinal_Gemelo_Cuadrillas_Caos.ipynb`: Gemelo 1 (A1 a A8) y teoría del caos (parte C). Ábrelo desde esta carpeta.
- `codigo/`: `calib.py`, `fuzzy_ot.py`, `twin_core.py` (motor del gemelo), `ortools_opt.py` (regla con OR-Tools) y los scripts que regeneran el notebook.
- `data/`: los 8 CSV del caso (OT 2025, cuadrillas, calendario, eventos ANS, base completa).
- `resultados/`: tablas y JSON de resultados; `ortools_semanas.csv` es la evaluación de 120 semanas (el notebook la reutiliza si existe).
- `figs/`: figuras del notebook.
- `web/`: gemelo interactivo y plataforma, ambos sin conexión.
- `plataforma-next/`: plataforma Next.js + Tailwind + PostgreSQL (Cuadriga). Incluye la sección **Rutas y turnos** del Gemelo 1 (secuencia de OT por cuadrilla y turno con horas extra) y la **Ciudad en vivo**, que anima la jornada como una ciudad isométrica. Suma la sección **Cargar OT**: se suben órdenes de trabajo en CSV (mismas 21 columnas del archivo del taller, con guía de campos y plantilla) y alimentan el catálogo del gemelo y el backlog de la demo en vivo.
