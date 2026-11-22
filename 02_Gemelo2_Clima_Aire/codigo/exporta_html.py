"""Datos compactos para gemelo_clima.html: abanicos de pronóstico, alertas por estación-día y resultados."""
import json, sys
import numpy as np, pandas as pd
sys.path.insert(0, ".")
from load_aire import leer_crudo, validar
from clima_core import ModeloAire, serie_estacion, CORTE, LIMITE_24H, H
DATA = "/home/claude/eda_analysis_dataset_kaggle/Dataset"; EST = [3, 12, 25, 28, 31, 38, 44, 48]
d, _ = leer_crudo(DATA); c, _ = validar(d); al = pd.read_csv("bt_alertas.csv", parse_dates=["dia"]); te = al[al.test]
q = lambda a: [round(float(v), 1) for v in np.percentile(a, [5, 25, 50, 75, 95], axis=0).T.reshape(-1)]
fan = {}; modelos = {}
for e in EST:
    se = serie_estacion(c, e); M = ModeloAire().ajustar(se); modelos[e] = (se, M)
    sub = te[(te.est == e)].dropna(subset=["obs"]); dias = list(sub.sort_values("obs", ascending=False).dia.iloc[:3]) + list(sub.sample(3, random_state=e).dia)
    out = []
    for dia in sorted(set(dias)):
        t0 = dia - 6 * H
        idx, ens = M.pronosticar(se, t0, 30, M.estado(se, t0), n=300, rng=np.random.default_rng([e, dia.dayofyear]))
        t1 = t0 - 24 * H; idx2, ens2 = M.pronosticar(se, t1, 54, M.estado(se, t1), n=300, rng=np.random.default_rng([e, 99]))
        obs = [None if np.isnan(v) else round(float(v), 1) for v in se.pm25.reindex(idx)]
        out.append(dict(dia=str(dia.date()), idx0=str(idx[0]), obs=obs, con=np.percentile(ens, [5, 25, 50, 75, 95], axis=0).round(1).tolist(), sin=np.percentile(ens2[:, -30:], [5, 25, 50, 75, 95], axis=0).round(1).tolist(),
                        p=round(float((ens[:, 6:30].mean(axis=1) > LIMITE_24H).mean()), 3), p_sin=round(float((ens2[:, -24:].mean(axis=1) > LIMITE_24H).mean()), 3), m24=round(float(np.median(ens[:, 6:30].mean(axis=1))), 1)))
    fan[e] = out
alertas = {int(e): [[str(r.dia.date())[5:], round(r.p, 3), None if np.isnan(r.obs) else round(r.obs, 1), bool(r.ev)] for r in g.sort_values("dia").itertuples()] for e, g in te.groupby("est")}
R = json.load(open("resultados_gemelo_clima.json")); O = json.load(open("ortools_clima.json"))
json.dump(dict(fan=fan, alertas=alertas, res={k: R[k] for k in ["rmse_horizonte", "sincronizacion", "rmse_climatologia", "horizonte_predictibilidad_h", "alertas", "p_star", "contingencia", "phi"]}, ortools=O), open("html_data.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("KB", round(len(open("html_data.json").read()) / 1024), {e: len(v) for e, v in fan.items()}, {e: len(v) for e, v in alertas.items()})
