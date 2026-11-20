"""Calibración de parámetros (Punto 1) a partir de 03/04/05/06/07."""
import numpy as np
import pandas as pd
from scipy import stats, optimize

ESPS = ["CONEXIONES", "INFRAESTRUCTURA", "MEDIDA_ESPECIAL", "REDES"]
SUBZ = ["METROPOLITANA SUR", "NORDESTE", "OCCIDENTE", "ORIENTE", "SUROESTE"]


def leer(dir_datos="."):
    rd = lambda f: pd.read_csv(f"{dir_datos}/{f}", encoding="utf-8-sig")
    return dict(plan=rd("03_planificacion_caso_3_meses_2025.csv"),
                res=rd("04_resultados_caso_3_meses_2025.csv"),
                cua=rd("05_cuadrillas.csv"), cal=rd("06_calendario.csv"),
                ev=rd("07_eventos_ans.csv"))


def calibrar(D):
    plan, res, cua, cal, ev = D["plan"].copy(), D["res"], D["cua"], D["cal"].copy(), D["ev"]
    cal["fecha"] = pd.to_datetime(cal["fecha"])
    bd = cal.loc[cal.es_dia_habil == 1, "fecha"].values.astype("datetime64[D]")
    bdi = lambda s: np.searchsorted(bd, pd.to_datetime(s).values.astype("datetime64[D]"))

    plan["prog"] = pd.to_datetime(plan.fecha_programacion)
    plan["rec"] = pd.to_datetime(plan.fecha_hora_recibo)

    # --- 1. días restantes SIN fuga: quitar extensiones registradas DESPUÉS de programar
    e = ev.merge(plan[["id_ot", "prog"]], on="id_ot")
    e["post"] = pd.to_datetime(e.fecha_evento).dt.normalize() > e.prog
    e["ext_bd"] = bdi(e.fecha_limite_nueva) - bdi(e.fecha_limite_anterior)
    ext_post = e[e.post].groupby("id_ot").ext_bd.sum()
    plan["ext_post"] = plan.id_ot.map(ext_post).fillna(0).astype(int)
    plan["dias_rest_sin_fuga"] = plan.dias_restantes_ans - plan.ext_post

    # --- 2. offset de recepción (para FIFO): días hábiles entre recepción y programación
    rec_bdi = bdi(plan.rec.dt.normalize())
    tod = (plan.rec - plan.rec.dt.normalize()).dt.total_seconds() / 86400
    es_habil = pd.Series(plan.rec.dt.normalize().values.astype("datetime64[D]")).isin(bd).values
    plan["rec_offset"] = (bdi(plan.prog) - rec_bdi) + np.where(es_habil, 1 - tod, 1.0)

    # --- 3. uniones SOLO para calibrar
    d = plan.merge(res, on="id_ot", how="left")
    vis = d[d.tiempo_servicio_real_min.notna()].copy()          # visitas (ejecutadas + no ejecutadas)
    ej = vis[vis.ejecutada == 1].copy()                          # resultado válido

    # servicio: log(real/target) ~ Normal(mu_c, sd_c) por complejidad
    ej["lr"] = np.log(ej.tiempo_servicio_real_min / ej.tiempo_target_min)
    serv = ej.groupby("complejidad_sintetica").lr.agg(["mean", "std"])

    # desplazamiento: media por (municipio, tipo_dir) * ruido Gamma(k, 1/k)
    md = vis.groupby(["municipio", "tipo_direccion"]).tiempo_desplazamiento_min.agg(["mean", "size"])
    sd_ = vis.groupby(["subzona", "tipo_direccion"]).tiempo_desplazamiento_min.mean()
    vis["mu_md"] = vis.groupby(["municipio", "tipo_direccion"]).tiempo_desplazamiento_min.transform("mean")
    ratio = (vis.tiempo_desplazamiento_min / vis.mu_md).values
    desp_k = stats.gamma.fit(ratio, floc=0)[0]
    vel = (ej.km_desplazamiento / ej.tiempo_desplazamiento_min).groupby(ej.tipo_direccion).mean()

    # incidentes: logit(p) = a + b * carga diaria de la cuadrilla
    vis["carga"] = vis.groupby(["id_cuadrilla", "fecha_ejecucion"]).id_ot.transform("size")
    x, y = vis.carga.values, vis.incidente.values

    def nll(t):
        z = t[0] + t[1] * x
        return np.sum(np.logaddexp(0, z)) - np.sum(y * z)
    inc_logit = optimize.minimize(nll, [-4, 0.1], method="Nelder-Mead").x
    delta_inc = ej[ej.incidente == 1].lr.mean() - ej[ej.incidente == 0].lr.mean()
    viab = vis[vis.apta_programacion == 1]
    p_fallo = (1 - viab[viab.incidente == 0].ejecutada.mean(), 1 - viab[viab.incidente == 1].ejecutada.mean())

    # costo: costo = a0 + b_h*(min/60)*tarifa_h + b_km*km*tarifa_km
    vc = vis.merge(cua[["id_cuadrilla", "costo_hora_cop", "costo_km_cop"]], on="id_cuadrilla")
    X = np.c_[np.ones(len(vc)),
              (vc.tiempo_servicio_real_min + vc.tiempo_desplazamiento_min) / 60 * vc.costo_hora_cop,
              vc.km_desplazamiento * vc.costo_km_cop]
    coef, *_ = np.linalg.lstsq(X, vc.costo_estimado_cop.values, rcond=None)
    r2 = 1 - np.var(vc.costo_estimado_cop.values - X @ coef) / np.var(vc.costo_estimado_cop.values)

    # --- 4. demanda: liberaciones diarias del snapshot, por día hábil
    plan["prog_bd"] = bd[np.minimum(np.searchsorted(bd, plan.prog.values.astype("datetime64[D]")), len(bd) - 1)]
    lib = plan.groupby("prog_bd").size()
    lib = lib[(lib.index >= np.datetime64("2025-06-03")) & (lib.index <= np.datetime64("2025-08-29"))]
    ldf = pd.DataFrame({"n": lib.values}, index=pd.to_datetime(lib.index))
    ldf["semana"] = ldf.index.isocalendar().week.values
    ldf["primero"] = ldf.groupby("semana").cumcount() == 0
    lam_lunes = ldf[ldf.primero].n.mean(); lam_otro = ldf[~ldf.primero].n.mean()
    resid_var = np.concatenate([ldf[ldf.primero].n - lam_lunes, ldf[~ldf.primero].n - lam_otro]).var(ddof=2)
    mu_bar = ldf.n.mean()
    nb_r = mu_bar ** 2 / max(resid_var - mu_bar, 1e-6)

    # --- 5. tabla bootstrap de OT (información PRE-ejecución + parámetros calibrados)
    grupos = [(e_, s) for e_ in ESPS for s in SUBZ]
    gmap = {g: i for i, g in enumerate(grupos)}
    key = list(zip(plan.municipio, plan.tipo_direccion))
    mu_md_map = md["mean"].to_dict()
    desp_est = np.array([mu_md_map.get(k, np.nan) for k in key])
    fb = np.array([sd_.get((s, t)) for s, t in zip(plan.subzona, plan.tipo_direccion)])
    desp_est = np.where(np.isnan(desp_est), fb, desp_est)
    pool = dict(
        grupo=np.array([gmap[(e_, s)] for e_, s in zip(plan.especialidad_requerida, plan.subzona)]),
        target=plan.tiempo_target_min.values,
        desp_est=desp_est,
        dias_rest=plan.dias_rest_sin_fuga.values,
        rec_offset=plan.rec_offset.values,
        apta=plan.apta_programacion.values,
        mu_serv=plan.complejidad_sintetica.map(serv["mean"]).values,
        sd_serv=plan.complejidad_sintetica.map(serv["std"]).values,
        vel=plan.tipo_direccion.map(vel).values,
        prioridad=plan.prioridad_proxy_0_100.values,
    )
    crews = cua.groupby(["especialidad", "subzona_base"])
    P = dict(
        pool=pool, grupos=grupos,
        crews_por_grupo=np.array([crews.size().get(g, 0) for g in grupos]),
        costo_hora_grupo=np.array([crews.costo_hora_cop.mean().get(g, np.nan) for g in grupos]),
        costo_km_grupo=np.array([crews.costo_km_cop.mean().get(g, np.nan) for g in grupos]),
        cap_min=int(cua.capacidad_min_dia.iloc[0]),
        lam_lunes=lam_lunes, lam_otro=lam_otro, nb_r=nb_r,
        desp_k=desp_k, inc_logit=tuple(inc_logit), delta_inc=delta_inc, p_fallo=p_fallo,
        costo_coef=tuple(coef), costo_r2=r2,
        serv_param=serv, vel=vel,
    )
    aux = dict(plan=plan, d=d, vis=vis, ej=ej, liberaciones=ldf, eventos=e, bd=bd)
    return P, aux
