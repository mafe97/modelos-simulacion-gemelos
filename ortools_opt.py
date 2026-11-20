"""Optimización con Google OR-Tools (CP-SAT) para el Gemelo 1.

Cada mañana, y por especialidad, el gemelo resuelve un problema de asignación con capacidad
(varias mochilas, una por cuadrilla disponible):

    max  Σ valor(OT) · x[OT, cuadrilla]  −  γ · Σ traslado(OT, cuadrilla) · x[OT, cuadrilla]
    s.a. cada OT se asigna a lo sumo a una cuadrilla
         Σ (traslado + servicio estimado) · x[OT, cuadrilla]  ≤  jornada
         x binaria (la OT de otra subzona solo se permite si el apoyo está activo)

El valor de una OT crece cuanto más cerca está de vencer (días restantes ≤ θ), de modo que el
solver salva primero las OT que se vencerían y, entre planes equivalentes, minimiza el traslado.
La simulación luego ejecuta ese plan con los tiempos reales (aleatorios), igual que para las demás reglas.
"""
import numpy as np
from ortools.sat.python import cp_model

ESC = 10          # factor de escala a enteros (décimas de minuto)


def valor_ot(rest, theta):
    """Valor de completar hoy una OT con `rest` días al vencimiento (entero)."""
    rest = np.asarray(rest, float)
    urg = np.clip(theta + 1 - rest, 0, theta + 3) / (theta + 1)      # 0 si falta mucho; crece al acercarse
    v = np.where(rest < 0, 150.0, 100.0 + 400.0 * np.minimum(urg, 1.0))
    return v.astype(int)


def planificar(rest, est_t, est_d, theta=2, gamma=0.5, cap=540, max_cand=90, dt=0.25):
    """rest: (n,) días al vencimiento; est_t, est_d: (n, m) minutos estimados totales y de traslado por cuadrilla.

    Devuelve (asignacion, info): asignacion[j] = índice de la cuadrilla (0..m-1) o -1.
    """
    n, m = est_t.shape
    if n == 0 or m == 0:
        return np.full(n, -1), dict(estado="VACIO", objetivo=0, candidatas=0)
    # se reducen candidatas a las más urgentes (el resto no cabe de todos modos: ~5 OT por cuadrilla)
    cand = np.argsort(rest * 1e3 + est_d.min(axis=1), kind="stable")[:max_cand]
    mdl = cp_model.CpModel()
    x = {}
    val = valor_ot(rest[cand], theta)
    for a, j in enumerate(cand):
        for k in range(m):
            if est_t[j, k] <= cap:
                x[a, k] = mdl.NewBoolVar(f"x{a}_{k}")
        mdl.Add(sum(x[a, k] for k in range(m) if (a, k) in x) <= 1) if any((a, k) in x for k in range(m)) else None
    for k in range(m):
        terms = [int(round(est_t[cand[a], k] * ESC // ESC)) * x[a, k] for a in range(len(cand)) if (a, k) in x]
        if terms:
            mdl.Add(sum(terms) <= int(cap))
    mdl.Maximize(sum(int(val[a] * ESC - gamma * est_d[cand[a], k] * ESC) * x[a, k] for (a, k) in x))
    s = cp_model.CpSolver()
    s.parameters.num_workers = 1                 # reproducible
    s.parameters.max_deterministic_time = dt
    s.parameters.random_seed = 7
    st = s.Solve(mdl)
    asign = np.full(n, -1)
    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        for (a, k), v in x.items():
            if s.Value(v):
                asign[cand[a]] = k
    return asign, dict(estado=s.StatusName(st), objetivo=s.ObjectiveValue() / ESC if st in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None, candidatas=len(cand))
