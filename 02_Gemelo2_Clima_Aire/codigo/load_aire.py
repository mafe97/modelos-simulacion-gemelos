"""Carga y validación del dataset SIATA 2017 (calidad del aire y meteorología, Valle de Aburrá)."""
import glob, re
import numpy as np, pandas as pd

VARS = ["pm25","pm10","pm1","no","no2","nox","ozono","co","so2","pst","dviento_ssr","haire10_ssr","p_ssr","pliquida_ssr","rglobal_ssr","taire10_ssr","vviento_ssr"]
RANGOS = {"pm25": (0, 999), "pm10": (0, 999), "no": (0, 1000), "no2": (0, 1000), "nox": (0, 2000), "ozono": (0, 400), "co": (0, 50), "so2": (0, 500),
          "dviento_ssr": (0, 360), "haire10_ssr": (0, 100), "p_ssr": (550, 700), "pliquida_ssr": (0, 200), "rglobal_ssr": (0, 1500),
          "taire10_ssr": (0, 40), "vviento_ssr": (0, 30)}


def leer_crudo(carpeta):
    fs = sorted(glob.glob(f"{carpeta}/*/estacion_data_calidadaire_*.csv"))
    partes = []
    for f in fs:
        d = pd.read_csv(f); d["archivo"] = f.split("/")[-1]; partes.append(d)
    d = pd.concat(partes, ignore_index=True)
    d["Fecha_Hora"] = pd.to_datetime(d.Fecha_Hora)
    return d, len(fs)


def validar(d):
    """Devuelve copia limpia + tabla de auditoría por variable (los CSV originales no se modifican)."""
    c = d.copy(); filas = []
    for v in VARS:
        x = c[v]; q = c.get("calidad_" + v)
        sent = x <= -9990
        flag = (q != 1) & ~sent if q is not None else pd.Series(False, index=x.index)
        lo, hi = RANGOS.get(v, (-np.inf, np.inf))
        fuera = ~sent & ~flag & ((x < lo) | (x > hi))
        sat = (v in ("pm25", "pm10")) & (x >= 999) & ~sent & ~flag
        malos = sent | flag | fuera | sat
        filas.append(dict(variable=v, registros=len(x), sentinela=int(sent.sum()), bandera_calidad=int(flag.sum()),
                          fuera_de_rango=int(fuera.sum()), saturacion_1000=int(sat.sum()), validos=int((~malos).sum()),
                          pct_validos=round(100 * (~malos).mean(), 1)))
        c.loc[malos, v] = np.nan
    return c, pd.DataFrame(filas)
