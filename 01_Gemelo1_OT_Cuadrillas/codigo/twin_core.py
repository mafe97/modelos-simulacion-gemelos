"""Gemelo digital de programación de cuadrillas (Taller Final).

Motor de simulación por eventos en minutos dentro de cada día hábil, con
arrastre de pendientes entre días. Reutiliza la calibración del Taller 2
(calib.py). Toda la aleatoriedad se pre-sortea por OT e intento para que
todas las reglas vean exactamente las mismas realizaciones (CRN).
"""
import heapq
import numpy as np
import pandas as pd

from calib import leer, calibrar, ESPS, SUBZ

CAP = 540            # minutos de jornada
MAXA = 4             # intentos pre-sorteados por OT
RULES = ["FIFO", "ALEATORIA", "VENCIMIENTO", "MENOR_DURACION", "MENOR_HOLGURA", "DIFUSA", "OPTIMIZADA"]
RULES_ORT = RULES + ["ORTOOLS"]   # + regla con plan de asignación resuelto por Google OR-Tools (CP-SAT)
BASELINE = ["FIFO", "ALEATORIA"]


# ----------------------------------------------------------------- calibración
def construir_parametros(dir_datos="data"):
    D = leer(dir_datos)
    P, aux = calibrar(D)
    plan, cua = aux["plan"], D["cua"]
    pool = P["pool"]
    pool["esp"] = plan.especialidad_requerida.map({e: i for i, e in enumerate(ESPS)}).values
    pool["sub"] = plan.subzona.map({s: i for i, s in enumerate(SUBZ)}).values
    pool["mun"] = pd.factorize(plan.municipio)[0]
    # cuadrillas
    cua = cua.copy()
    cua["esp_i"] = cua.especialidad.map({e: i for i, e in enumerate(ESPS)})
    cua["sub_i"] = cua.subzona_base.map({s: i for i, s in enumerate(SUBZ)})
    # tiempo extra entre bases de subzonas (apoyo inter-subzona)
    base = cua.groupby("sub_i")[["lat_base", "lon_base"]].mean().reindex(range(len(SUBZ)))
    lat, lon = np.radians(base.lat_base.values), np.radians(base.lon_base.values)
    dlat, dlon = lat[:, None] - lat[None, :], lon[:, None] - lon[None, :]
    a = np.sin(dlat / 2) ** 2 + np.cos(lat[:, None]) * np.cos(lat[None, :]) * np.sin(dlon / 2) ** 2
    km = 2 * 6371 * np.arcsin(np.sqrt(a))
    vel_rural = float(P["vel"].get("RURAL", 0.6))
    P["extra_sub_min"] = km * 1.3 / vel_rural          # factor de sinuosidad vial 1,3
    P["km_sub"] = km
    P["crew_esp"] = cua.esp_i.values
    P["crew_sub"] = cua.sub_i.values
    P["crew_h"] = cua.costo_hora_cop.values.astype(float)
    P["crew_km"] = cua.costo_km_cop.values.astype(float)
    P["crew_id"] = cua.id_cuadrilla.values
    P["urg_table"] = None
    return P, aux, D


# ----------------------------------------------------------------- generación
def _ruido(rng, n):
    return dict(z_serv=rng.standard_normal((n, MAXA)),
                e_desp=None,
                u_inc=rng.random((n, MAXA)),
                u_fail=rng.random((n, MAXA)),
                u_rand=rng.random(n))


def generar_llegadas(P, seed, dia, f_llegadas=1.0, lunes=None):
    """OT liberadas el día `dia` (atributos pre-ejecución + ruido propio)."""
    rng = np.random.default_rng([seed, 7, dia + 1000])
    lun = (dia % 5 == 0) if lunes is None else lunes
    mu = (P["lam_lunes"] if lun else P["lam_otro"]) * f_llegadas
    r = P["nb_r"]
    n = int(rng.negative_binomial(r, r / (r + mu)))
    pool = P["pool"]
    idx = rng.integers(0, len(pool["target"]), n)
    idx = idx[pool["apta"][idx] == 1]
    n = idx.size
    nz = _ruido(rng, n)
    nz["e_desp"] = rng.gamma(P["desp_k"], 1 / P["desp_k"], (n, MAXA))
    tod = rng.random(n)
    return dict(idx=idx, release=np.full(n, dia), rec=dia - pool["rec_offset"][idx] + tod * 0.0,
                deadline=dia + pool["dias_rest"][idx], **nz)


def estado_inicial(P, seed, dias_backlog=1):
    """Arranque: un día de inventario liberado antes del día 0."""
    parts = [generar_llegadas(P, seed, -k - 1, lunes=False) for k in range(dias_backlog)]
    return {"ots": _concat(parts), "dia": 0}


def _concat(parts):
    out = {}
    for k in parts[0]:
        out[k] = np.concatenate([p[k] for p in parts])
    n = out["idx"].size
    out.update(done=np.zeros(n, bool), done_day=np.full(n, -999), intentos=np.zeros(n, int),
               avail=out["release"] + 1)
    return out


def anexar(ots, nuevas):
    n = nuevas["idx"].size
    nuevas = dict(nuevas)
    nuevas.update(done=np.zeros(n, bool), done_day=np.full(n, -999), intentos=np.zeros(n, int),
                  avail=nuevas["release"] + 1)
    return {k: np.concatenate([ots[k], nuevas[k]]) for k in ots}


# ----------------------------------------------------------------- reglas
def urgencia_difusa(prio, dias):
    """Índice de urgencia Mamdani del Taller 2 (tabla precalculada)."""
    from fuzzy_ot import inferir
    return inferir(prio, dias)


_URG = {}


def _urg_vec(prio, dias):
    out = np.empty(prio.size)
    for i, (p, d) in enumerate(zip(prio, np.clip(dias, -5, 15))):
        k = (int(p), int(d))
        if k not in _URG:
            _URG[k] = urgencia_difusa(*k)
        out[i] = _URG[k]
    return out


def clave(rule, c, dia, est_desp, est_tot, ots, P, cfg):
    """Prioridad (menor = primero) para los candidatos c."""
    if rule == "FIFO":
        return ots["rec"][c]
    if rule == "ALEATORIA":
        return ots["u_rand"][c]
    if rule == "VENCIMIENTO":
        return ots["deadline"][c] + 1e-4 * ots["rec"][c]
    if rule == "MENOR_DURACION":
        return est_tot
    if rule == "MENOR_HOLGURA":
        return (ots["deadline"][c] - dia) - est_tot / CAP
    if rule == "DIFUSA":
        prio = P["pool"]["prioridad"][ots["idx"][c]]
        return -_urg_vec(prio, ots["deadline"][c] - dia)
    if rule in ("OPTIMIZADA", "ORTOOLS"):
        theta, w = cfg.get("theta", 1), cfg.get("w_desp", 1.0)
        rest = ots["deadline"][c] - dia
        tier = np.where(rest <= theta, 0, 1)
        # urgentes: por vencimiento y, a igualdad, por cercanía; resto: por tiempo estimado ponderado
        sec = np.where(tier == 0, rest * 1e3 + est_desp, w * est_desp + (est_tot - est_desp))
        return tier * 1e7 + sec
    raise ValueError(rule)


# ----------------------------------------------------------------- simulación
def simular(ots, P, rule, dia0, ndias, seed_crew, cfg=None, f_dur=1.0, f_desp=1.0,
            crews=None, extra_min=0, p_disp=0.96, registrar=False):
    """Avanza `ndias` días hábiles sobre `ots` (se modifica en sitio)."""
    cfg = cfg or {}
    pool = P["pool"]
    ce, cs = P["crew_esp"], P["crew_sub"]
    if crews is not None:
        ce, cs = crews
    ncrew = ce.size
    help_on = cfg.get("ayuda", False) if rule == "OPTIMIZADA" else (rule == "ORTOOLS")
    a0, bh, bk = P["costo_coef"]
    ia, ib = P["inc_logit"]
    pf0, pf1 = P["p_fallo"]
    extra = P["extra_sub_min"]
    ch = P["crew_h"] if crews is None else np.resize(P["crew_h"], ncrew)
    ck = P["crew_km"] if crews is None else np.resize(P["crew_km"], ncrew)
    cap = CAP + extra_min
    m = dict(serv=0.0, desp=0.0, km=0.0, costo=0.0, extra=0.0, visitas=0, inc=0, fallos=0, ayuda=0)
    log = [] if registrar else None
    idx = ots["idx"]
    target = pool["target"][idx].astype(float)
    desp_m = pool["desp_est"][idx]
    esp = pool["esp"][idx]
    sub = pool["sub"][idx]
    mu, sd, vel = pool["mu_serv"][idx], pool["sd_serv"][idx], pool["vel"][idx]
    crng = np.random.default_rng([seed_crew, 99])
    disp_tab = crng.random((dia0 + ndias + 5, ncrew)) < p_disp
    for dia in range(dia0, dia0 + ndias):
        abiertas = (~ots["done"]) & (ots["avail"] <= dia)
        disp = disp_tab[dia]
        for e in range(len(ESPS)):
            heap = [(0.0, k, 0) for k in np.nonzero((ce == e) & disp)[0]]
            heapq.heapify(heap)
            cand_e = np.nonzero(abiertas & (esp == e))[0]
            tomadas = np.zeros(cand_e.size, bool)
            plan = None
            if rule == "ORTOOLS" and cand_e.size and heap:
                from ortools_opt import planificar
                ks = np.array([h[1] for h in heap])
                est_d_m = desp_m[cand_e][:, None] + np.where(sub[cand_e][:, None] == cs[ks][None, :], 0.0, extra[cs[ks][None, :], sub[cand_e][:, None]])
                asg, _ = planificar(ots["deadline"][cand_e] - dia, est_d_m + target[cand_e][:, None], est_d_m, theta=cfg.get("theta", 2), gamma=cfg.get("w_desp", 1.0) * 0.5, cap=cap)
                plan = np.full(cand_e.size, -1); plan[asg >= 0] = ks[asg[asg >= 0]]
            while heap and cand_e.size:
                t, k, pos = heapq.heappop(heap)
                resto = cap - t
                libres = cand_e[~tomadas]
                if libres.size == 0:
                    break
                same = sub[libres] == cs[k]
                est_d = desp_m[libres] + np.where(same, 0.0, extra[cs[k], sub[libres]])
                est_t = est_d + target[libres]
                ok = est_t <= resto
                if not help_on:
                    ok &= same
                if not ok.any():
                    continue
                cset, ed, et = libres[ok], est_d[ok], est_t[ok]
                key = clave(rule, cset, dia, ed, et, ots, P, cfg)
                if help_on:
                    # el apoyo a otra subzona solo se usa si no queda nada propio que quepa
                    key = key + np.where(sub[cset] == cs[k], 0, 1e9)
                if plan is not None:
                    # las OT que el solver asignó a esta cuadrilla van primero; luego el resto (como la regla optimizada)
                    asignado = plan[np.searchsorted(cand_e, cset)] == k
                    key = key + np.where(asignado, -1e12, 0.0)
                j = int(np.argmin(key))
                o = cset[j]
                a = min(ots["intentos"][o], MAXA - 1)
                pos += 1
                p_inc = 1 / (1 + np.exp(-(ia + ib * pos)))
                inc = ots["u_inc"][o, a] < p_inc
                ts = target[o] * np.exp(mu[o] + sd[o] * ots["z_serv"][o, a]) * f_dur * (np.exp(P["delta_inc"]) if inc else 1)
                td = ed[j] * ots["e_desp"][o, a] * f_desp
                km = td * vel[o]
                fin = t + td + ts
                fallo = ots["u_fail"][o, a] < (pf1 if inc else pf0)
                m["serv"] += ts; m["desp"] += td; m["km"] += km; m["visitas"] += 1; m["inc"] += int(inc)
                m["costo"] += a0 + bh * (ts + td) / 60 * ch[k] + bk * km * ck[k]
                m["extra"] += max(0.0, fin - cap)
                m["ayuda"] += int(sub[o] != cs[k])
                ots["intentos"][o] += 1
                tomadas[np.searchsorted(cand_e, o)] = True
                if fallo:
                    m["fallos"] += 1
                    ots["avail"][o] = dia + 1
                else:
                    ots["done"][o] = True
                    ots["done_day"][o] = dia
                if registrar:
                    log.append((dia, int(k), int(o), float(t), float(td), float(ts), bool(fallo), bool(inc)))
                heapq.heappush(heap, (fin, k, pos))
    return m, log


def indicadores(ots, dia_ini, dia_fin, m, ncrew):
    """KPI de la ventana [dia_ini, dia_fin)."""
    term = ots["done"] & (ots["done_day"] >= dia_ini) & (ots["done_day"] < dia_fin)
    tarde = term & (ots["done_day"] > ots["deadline"])
    abiertas = ~ots["done"] & (ots["release"] < dia_fin)
    venc_ab = abiertas & (ots["deadline"] < dia_fin)
    nuevas_incumpl = tarde.sum() + (venc_ab & (ots["deadline"] >= dia_ini - 1)).sum()
    den = term.sum() + venc_ab.sum()
    dias = dia_fin - dia_ini
    return dict(completadas=int(term.sum()), completadas_tarde=int(tarde.sum()),
                abiertas=int(abiertas.sum()), abiertas_vencidas=int(venc_ab.sum()),
                incumpl=float((tarde.sum() + venc_ab.sum()) / max(den, 1)),
                min_servicio=m["serv"], min_desplaz=m["desp"], km=m["km"], costo=m["costo"],
                costo_por_ot=m["costo"] / max(term.sum(), 1), visitas=m["visitas"], fallos=m["fallos"],
                incidentes=m["inc"], min_extra=m["extra"], ayudas=m["ayuda"],
                utilizacion=(m["serv"] + m["desp"]) / (ncrew * dias * CAP))


def copiar(ots):
    return {k: v.copy() for k, v in ots.items()}


def correr_ventana(P, rule, seed, dias=5, cfg=None, f_llegadas=1.0, dias_backlog=1, **kw):
    """Escenario completo: inventario inicial + `dias` días de llegadas (todo con la misma semilla)."""
    st = estado_inicial(P, seed, dias_backlog)
    ots = st["ots"]
    for d in range(dias):
        ots = anexar(ots, generar_llegadas(P, seed, d, f_llegadas))
    m, _ = simular(ots, P, rule, 0, dias, seed, cfg, **kw)
    ncrew = (kw["crews"][0] if kw.get("crews") is not None else P["crew_esp"]).size
    return indicadores(ots, 0, dias, m, ncrew)


# ----------------------------------------------------------------- gemelo digital
CFG_OPT = {"theta": 2, "w_desp": 1.0, "ayuda": True}


class Realidad:
    """Operación 'real' sintética: sus dados (semilla_real) son desconocidos para el gemelo."""

    def __init__(self, P, semilla_real, f_llegadas=1.0, p_disp=0.96, crews=None, extra_min=0):
        self.P, self.seed, self.fl, self.p_disp, self.crews = P, semilla_real, f_llegadas, p_disp, crews
        self.extra_min = extra_min
        self.ncrew = (crews[0] if crews is not None else P["crew_esp"]).size
        self.ots = estado_inicial(P, semilla_real)["ots"]
        self.dia = 0
        self.historial = []

    def avanzar(self, regla, cfg=None, dias=1):
        for _ in range(dias):
            self.ots = anexar(self.ots, generar_llegadas(self.P, self.seed, self.dia, self.fl))
            m, _ = simular(self.ots, self.P, regla, self.dia, 1, self.seed, cfg, p_disp=self.p_disp, crews=self.crews,
                           extra_min=self.extra_min)
            k = indicadores(self.ots, self.dia, self.dia + 1, m, self.ncrew)
            k.update(dia=self.dia, regla=regla)
            self.historial.append(k)
            self.dia += 1

    def observar(self):
        """Lo que un sistema de información reportaría: atributos y estado, sin los dados futuros."""
        visibles = ["idx", "release", "rec", "deadline", "done", "done_day", "intentos", "avail"]
        return {"dia": self.dia, "ots": {k: self.ots[k].copy() for k in visibles}}


class Gemelo:
    """Copia sincronizada del estado + experimentos con números aleatorios comunes."""

    def __init__(self, P, semilla_gemelo=777):
        self.P, self.seed = P, semilla_gemelo
        self.copia, self.dia_sync = None, None

    def sincronizar(self, observacion):
        self.copia, self.dia_sync = observacion, observacion["dia"]

    def antiguedad(self, dia_real):
        return None if self.dia_sync is None else dia_real - self.dia_sync

    def _escenario(self, rep):
        """Reconstruye OT abiertas con dados NUEVOS (el gemelo no conoce los reales)."""
        base = self.copia["ots"]
        n = base["idx"].size
        rng = np.random.default_rng([self.seed, rep, self.dia_sync])
        nz = _ruido(rng, n)
        nz["e_desp"] = rng.gamma(self.P["desp_k"], 1 / self.P["desp_k"], (n, MAXA))
        ots = {k: v.copy() for k, v in base.items()}
        ots.update(nz)
        return ots

    def experimentar(self, reglas, horizonte=3, reps=30, cfgs=None, **kw):
        cfgs = cfgs or {}
        filas = []
        for rep in range(reps):
            esc = self._escenario(rep)
            futuras = [generar_llegadas(self.P, self.seed * 1000 + rep, self.dia_sync + d) for d in range(horizonte)]
            for r in reglas:
                ots = copiar(esc)
                for d, nuevas in enumerate(futuras):
                    ots = anexar(ots, nuevas)
                m, _ = simular(ots, self.P, r, self.dia_sync, horizonte, self.seed * 1000 + rep, cfgs.get(r), **kw)
                nc = (kw["crews"][0] if kw.get("crews") is not None else self.P["crew_esp"]).size
                k = indicadores(ots, self.dia_sync, self.dia_sync + horizonte, m, nc)
                k["deuda"] = k["completadas_tarde"] + k["abiertas_vencidas"]
                k.update(regla=r, rep=rep)
                filas.append(k)
        return pd.DataFrame(filas)

    @staticmethod
    def decidir(res, objetivo="deuda"):
        g = res.groupby("regla")[[objetivo, "costo_por_ot", "completadas"]].mean()
        return g[objetivo].idxmin(), g
