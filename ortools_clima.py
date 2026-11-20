"""Gemelo 2 + Google OR-Tools: ¿en qué zonas aplicar la contingencia vehicular con un presupuesto limitado?

1) El gemelo pronostica (300 escenarios) cada estación-día de septiembre–diciembre y estima los días de
   excedencia esperados con reducciones de tráfico de 0, 10, 20 y 30 %.
2) OR-Tools (CP-SAT) resuelve un problema de **mochila de elección múltiple**: para cada zona/estación se elige
   un nivel de reducción (0/10/20/30 %) con costo creciente, minimizando los días de excedencia esperados
   con un presupuesto total B. Barriendo B se obtiene la frontera costo–beneficio.
"""
import json, sys, time
import numpy as np, pandas as pd
sys.path.insert(0, ".")
from load_aire import leer_crudo, validar
from clima_core import ModeloAire, serie_estacion, contingencia, CORTE, LIMITE_24H, H
from ortools.sat.python import cp_model

DATA = "/home/claude/eda_analysis_dataset_kaggle/Dataset"
EST = [3, 12, 25, 28, 31, 38, 44, 48]; NIV = [0.0, 0.1, 0.2, 0.3]

def tabla_esperados():
    d, _ = leer_crudo(DATA); c, _ = validar(d); filas = []; trafico = {}
    for e in EST:
        se = serie_estacion(c, e); Me = ModeloAire().ajustar(se); dm = se.pm25.resample("D").agg(["mean", "count"])
        pico = se.pm25[(se.hora.isin(range(6, 20))) & (se.tipo == 0)].mean(); noche = se.pm25[(se.hora.isin(range(0, 5))) & (se.tipo == 0)].mean()
        trafico[e] = float(max(pico - Me.fondo, 1))                                   # PM2.5 "de tráfico" sobre el fondo
        esp = np.zeros(len(NIV)); n = 0
        for dia in pd.date_range(CORTE, "2017-12-31"):
            t0 = dia - 6 * H
            idx, ens = Me.pronosticar(se, t0, 30, Me.estado(se, t0), n=300, rng=np.random.default_rng([e, dia.dayofyear])); n += 1
            for j, r in enumerate(NIV):
                x = contingencia(ens, idx, Me.fondo, r) if r > 0 else ens
                esp[j] += (x[:, 6:30].mean(axis=1) > LIMITE_24H).mean()
        for j, r in enumerate(NIV): filas.append(dict(estacion=e, reduccion=r, dias_esperados=esp[j]))
        print(e, np.round(esp, 1), flush=True)
    return pd.DataFrame(filas), trafico

def resolver(esp, costo, presupuesto, max_zonas_30=None):
    """esp[s][j]: días esperados de la estación s con nivel j; costo[s][j] entero. Devuelve (niveles, objetivo)."""
    m = cp_model.CpModel(); S = len(esp); x = {(s, j): m.NewBoolVar(f"x{s}_{j}") for s in range(S) for j in range(len(NIV))}
    for s in range(S): m.AddExactlyOne(x[s, j] for j in range(len(NIV)))
    m.Add(sum(costo[s][j] * x[s, j] for s in range(S) for j in range(len(NIV))) <= presupuesto)
    if max_zonas_30 is not None: m.Add(sum(x[s, len(NIV) - 1] for s in range(S)) <= max_zonas_30)
    m.Minimize(sum(int(round(esp[s][j] * 100)) * x[s, j] for s in range(S) for j in range(len(NIV))))
    sol = cp_model.CpSolver(); sol.parameters.num_workers = 1; st = sol.Solve(m)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE): return None, None
    return [next(j for j in range(len(NIV)) if sol.Value(x[s, j])) for s in range(S)], sol.ObjectiveValue() / 100

if __name__ == "__main__":
    t = time.time(); T, trafico = tabla_esperados(); print("pronósticos:", round(time.time() - t), "s")
    esp = [[float(T[(T.estacion == e) & (np.isclose(T.reduccion, r))].dias_esperados.iloc[0]) for r in NIV] for e in EST]
    # costo ilustrativo (millones COP / mes): proporcional al tráfico que hay que gestionar en la zona
    tr = np.array([trafico[e] for e in EST]); unidad = 10 * tr / tr.mean()
    costo = [[int(round(unidad[s] * 10 * r)) for r in NIV] for s in range(len(EST))]        # 0, 1×, 2×, 3× la unidad de la zona
    base = sum(e[0] for e in esp); res = []
    for B in range(0, sum(c[-1] for c in costo) + 1, 5):
        niv, obj = resolver(esp, costo, B)
        res.append(dict(presupuesto=B, dias_esperados=obj, evitados=base - obj, niveles=niv, gasto=sum(costo[s][j] for s, j in enumerate(niv))))
    out = dict(estaciones=EST, niveles=NIV, esperados=esp, costo=costo, trafico=trafico, base=base, frontera=res)
    json.dump(out, open("ortools_clima.json", "w"), ensure_ascii=False, indent=1)
    uni = sum(c[2] for c in costo)           # todas las zonas al 20 %
    for B in (0, 20, 40, 60, 80, 100):
        niv, obj = resolver(esp, costo, B); print("B", B, "días", round(obj, 1), "niveles", [int(NIV[j] * 100) for j in niv])
    print("uniforme 20 % costo", uni, "días", round(sum(e[2] for e in esp), 1))
