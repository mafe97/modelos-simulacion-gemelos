"""Figura del mapa de calor (croquis) para el notebook: IDW + estadística zonal por municipio."""
import json, numpy as np, pandas as pd, matplotlib.pyplot as plt, geopandas as gpd
from matplotlib.path import Path as MPath
from matplotlib.patches import PathPatch
from matplotlib.colors import LinearSegmentedColormap, Normalize
from shapely.geometry import Point

M = json.load(open("mapa_data.json")); CMAP = LinearSegmentedColormap.from_list("pm", ["#2E7D6B", "#F2E394", "#E9A23B", "#C8431A", "#7A1E2E"])
W, H = M["W"], M["H"]

def idw(xs, ys, vs, gx, gy, p=2.0):
    d2 = (gx[..., None] - xs) ** 2 + (gy[..., None] - ys) ** 2 + 1e-6
    w = 1 / d2 ** (p / 2); return (w * vs).sum(-1) / w.sum(-1)

def parse(dstr):
    verts, codes = [], []
    for ring in dstr.split("Z"):
        if not ring: continue
        pts = [tuple(map(float, p.split(","))) for p in ring.lstrip("M").split("L")]
        verts += pts; codes += [MPath.MOVETO] + [MPath.LINETO] * (len(pts) - 1)
    return MPath(verts, codes)

def valores(mes=None, tipo=0, hora=None):
    out = {}
    for e in M["estaciones"]:
        cl = M["clim"].get(str(e["cod"]))
        if not cl: continue
        m = cl["anual"] if mes is None else cl["mensual"][str(mes)]
        fila = m[tipo]; v = [x for x in fila if x is not None] if hora is None else ([fila[hora]] if fila[hora] is not None else [])
        if v: out[e["cod"]] = (e["x"], e["y"], float(np.mean(v)))
    return out

def mapa(ax, vals, titulo, vmax=45, zonal=False, anot=True):
    ax.set_xlim(0, W); ax.set_ylim(0, H); ax.set_aspect("equal"); ax.set_facecolor("#EEF2F0")
    xs, ys, vs = map(np.array, zip(*vals.values())); gx, gy = np.meshgrid(np.linspace(0, W, 220), np.linspace(0, H, 220)); Z = idw(xs, ys, vs, gx, gy)
    norm = Normalize(0, vmax); union = None
    for mu in M["municipios"]:
        p = parse(mu["d"]); patch = PathPatch(p, fc="none", ec="#33404A", lw=.8, zorder=3); ax.add_patch(patch)
        if not zonal:
            im = ax.imshow(Z, extent=(0, W, 0, H), origin="lower", cmap=CMAP, norm=norm, alpha=.92, zorder=2); im.set_clip_path(PathPatch(p, transform=ax.transData))
        else:
            inside = p.contains_points(np.c_[gx.ravel(), gy.ravel()]).reshape(gx.shape)
            if inside.any():
                mean = Z[inside].mean(); ax.add_patch(PathPatch(p, fc=CMAP(norm(mean)), ec="#33404A", lw=.8, zorder=2))
                cx, cy = gx[inside].mean(), gy[inside].mean(); ax.text(cx, cy, f"{mu['nombre']}\n{mean:.0f}", ha="center", va="center", fontsize=6.5, zorder=5, color="#10161B", weight="bold")
    ax.plot(*zip(*[tuple(map(float, q.split(","))) for q in M["rio"].lstrip("M").split("L")]), color="#2A78D6", lw=1.6, ls=(0, (6, 2)), zorder=4, alpha=.85)
    for e in M["estaciones"]:
        ok = e["cod"] in vals; ax.scatter(e["x"], e["y"], s=34 if ok else 18, c="#10161B" if ok else "white", ec="white" if ok else "#667", lw=.8, zorder=6)
        if anot and ok: ax.annotate(str(e["cod"]), (e["x"], e["y"]), xytext=(3, 3), textcoords="offset points", fontsize=6, zorder=7)
    ax.set_title(titulo, fontsize=10); ax.set_xticks([]); ax.set_yticks([])
    return norm

if __name__ == "__main__":
    fig, ax = plt.subplots(1, 3, figsize=(16, 6))
    mapa(ax[0], valores(None, 0, 8), "Laboral 8:00 (hora pico)\nSuperficie IDW de PM2.5 (µg/m³)")
    mapa(ax[1], valores(None, 0, None), "Promedio de un día laboral\nPromedio zonal por municipio", zonal=True)
    mapa(ax[2], valores(None, 2, None), "Domingo y festivo (sin tráfico)\nPromedio zonal por municipio", zonal=True)
    sm = plt.cm.ScalarMappable(norm=Normalize(0, 45), cmap=CMAP); cb = fig.colorbar(sm, ax=ax, fraction=.015, pad=.01); cb.set_label("PM2.5 (µg/m³)")
    fig.suptitle("Croquis del Valle de Aburrá · mapa de calor por zonas (SIATA 2017). Línea azul: río Medellín (esquemático); puntos: estaciones", fontsize=11)
    plt.savefig("figs_clima/b7_mapa_calor.png", dpi=130, bbox_inches="tight"); print("ok")
