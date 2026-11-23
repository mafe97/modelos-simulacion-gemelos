"""Ubicación de la carpeta Dataset de SIATA 2017 (repositorio eda_analysis_dataset_kaggle).

Se busca, en este orden: la variable de entorno SIATA_DATASET, una carpeta Dataset/ en el directorio
actual o en la carpeta del Gemelo 2, y el repositorio eda_analysis_dataset_kaggle clonado dentro de
este repositorio o junto a él.
"""
import os
from pathlib import Path

AQUI = Path(__file__).resolve().parent            # 02_Gemelo2_Clima_Aire/codigo
CANDIDATAS = [
    Path("Dataset"),
    AQUI.parent / "Dataset",
    AQUI.parents[1] / "eda_analysis_dataset_kaggle" / "Dataset",
    AQUI.parents[2] / "eda_analysis_dataset_kaggle" / "Dataset",
]


def ruta_dataset():
    env = os.environ.get("SIATA_DATASET")
    for c in ([Path(env)] if env else []) + CANDIDATAS:
        if c.is_dir():
            return str(c)
    raise FileNotFoundError("No se encontró la carpeta Dataset de SIATA: clone el repositorio "
                            "eda_analysis_dataset_kaggle junto a este o defina SIATA_DATASET con su ruta.")
