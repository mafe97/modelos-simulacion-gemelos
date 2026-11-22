"""Sistema de inferencia difusa Mamdani (implementación propia) – Punto 5."""
import numpy as np

D_MIN, D_MAX = -5.0, 15.0          # universo de días restantes (se satura fuera)


def trimf(x, a, b, c):
    x = np.asarray(x, float)
    izq = np.where(b > a, (x - a) / (b - a + 1e-12), (x >= b).astype(float))
    der = np.where(c > b, (c - x) / (c - b + 1e-12), (x <= b).astype(float))
    return np.clip(np.minimum(izq, der), 0, 1)


def trapmf(x, a, b, c, d):
    x = np.asarray(x, float)
    izq = np.ones_like(x) if b == a else (x - a) / (b - a)
    der = np.ones_like(x) if d == c else (d - x) / (d - c)
    y = np.minimum(np.minimum(izq, 1), der)
    y = np.where((x < a) | (x > d), 0, y)
    if a == b: y = np.where(x <= b, np.where(x >= a, 1.0, y), y)
    if c == d: y = np.where(x >= c, np.where(x <= d, 1.0, y), y)
    return np.clip(y, 0, 1)


def norm_dias(d):
    """Normalización: u = (clip(d,-5,15)+5)/20 en [0,1]; u=0.25 equivale a 0 días."""
    return (np.clip(np.asarray(d, float), D_MIN, D_MAX) - D_MIN) / (D_MAX - D_MIN)


def u(dias):   # días -> universo normalizado (para escribir parámetros legibles)
    return (np.asarray(dias, float) - D_MIN) / (D_MAX - D_MIN)


# ---- etiquetas lingüísticas ---------------------------------------------
MF_PRIO = {
    "BAJA":  ("trap", (0, 0, 35, 50)),
    "MEDIA": ("tri",  (35, 60, 85)),
    "ALTA":  ("trap", (70, 88, 100, 100)),
}
MF_DIAS = {  # parámetros en DÍAS; se evalúan sobre el universo normalizado
    "VENCIDO":  ("trap", (-5, -5, -0.5, 0.5)),
    "CRITICO":  ("tri",  (-0.5, 1, 3)),
    "MODERADO": ("trap", (2, 4, 6, 8)),
    "HOLGADO":  ("trap", (6, 9, 15, 15)),
}
MF_URG = {
    "BAJA":    ("trap", (0, 0, 15, 35)),
    "MEDIA":   ("tri",  (25, 45, 65)),
    "ALTA":    ("tri",  (55, 72, 88)),
    "CRITICA": ("trap", (80, 92, 100, 100)),
}

# SI <dias> Y <prioridad> ENTONCES <urgencia>   (None = cualquier prioridad)
REGLAS = [
    ("VENCIDO",  None,              "CRITICA"),
    ("CRITICO",  ("ALTA",),         "CRITICA"),
    ("CRITICO",  ("MEDIA",),        "ALTA"),
    ("CRITICO",  ("BAJA",),         "ALTA"),
    ("MODERADO", ("ALTA",),         "ALTA"),
    ("MODERADO", ("MEDIA",),        "MEDIA"),
    ("MODERADO", ("BAJA",),         "BAJA"),
    ("HOLGADO",  ("ALTA",),         "MEDIA"),
    ("HOLGADO",  ("MEDIA", "BAJA"), "BAJA"),
]

Y = np.linspace(0, 100, 1001)   # universo de salida


def _mf(x, spec, dias=False):
    tipo, p = spec
    if dias:
        p = tuple(u(np.array(p)))
    return trimf(x, *p) if tipo == "tri" else trapmf(x, *p)


def fuzzificar(prioridad, dias):
    up = {k: float(_mf(np.clip(prioridad, 0, 100), v)) for k, v in MF_PRIO.items()}
    ud = {k: float(_mf(norm_dias(dias), v, dias=True)) for k, v in MF_DIAS.items()}
    return up, ud


def inferir(prioridad, dias, detalle=False):
    up, ud = fuzzificar(prioridad, dias)
    agregada = np.zeros_like(Y)
    activ = []
    for d_lab, p_labs, out in REGLAS:
        a_p = 1.0 if p_labs is None else max(up[l] for l in p_labs)   # OR = max
        w = min(ud[d_lab], a_p)                                          # AND = min
        activ.append(w)
        agregada = np.maximum(agregada, np.minimum(w, _mf(Y, MF_URG[out])))  # implicación min, agregación max
    area = agregada.sum()
    z = float((Y * agregada).sum() / area) if area > 0 else 50.0           # centroide
    if detalle:
        return z, dict(mu_prio=up, mu_dias=ud, activaciones=activ, agregada=agregada)
    return z