"""Genera el tablero interactivo del Gemelo 2 (web/gemelo_clima.html) y su copia para GitHub Pages (docs/).

No vuelve a correr el gemelo: inserta en codigo/plantilla_gemelo_clima.html los resultados ya calculados
  resultados/mapa_data.json                    climatología por estación, municipios y estaciones (prepara_mapa.py)
  resultados/html_data.json                    abanicos, alertas, métricas y OR-Tools (exporta_html.py)
  resultados/valle_aburra_municipios.geojson   municipios recortados y simplificados (EPSG:3116)
y agrega la geometría en longitud/latitud (pyproj) para dibujar el mapa de calor sobre el mapa de calles.
Plotly y Apache ECharts van en web/vendor/ (y se copia a docs/vendor/), así que la página abre sin servidor.

    python codigo/genera_web.py          # desde 02_Gemelo2_Clima_Aire/ o desde cualquier carpeta
"""
import json
import shutil
from pathlib import Path

import numpy as np
from pyproj import Transformer

BASE = Path(__file__).resolve().parents[1]                 # 02_Gemelo2_Clima_Aire
RES, WEB = BASE / "resultados", BASE / "web"
DOCS = BASE.parent / "docs"                                # sitio de GitHub Pages
PLANTILLA = Path(__file__).with_name("plantilla_gemelo_clima.html")
A_MAGNA = Transformer.from_crs("EPSG:4326", "EPSG:3116", always_xy=True)
A_WGS = Transformer.from_crs("EPSG:3116", "EPSG:4326", always_xy=True)


def geometria(mapa: dict) -> dict:
    """Pasa el croquis (km en EPSG:3116, eje y hacia abajo) a longitud/latitud."""
    # mismo marco que prepara_mapa.py: caja EPSG:3116 de los puntos (-75.70, 6.06) y (-75.30, 6.46)
    xs, ys = A_MAGNA.transform([-75.70, -75.30], [6.06, 6.46])
    x0, y0 = min(xs), min(ys)
    W, H = mapa["W"], mapa["H"]
    assert abs((max(xs) - x0) / 1000 - W) < 0.01 and abs((max(ys) - y0) / 1000 - H) < 0.01, "el marco no coincide con mapa_data.json"

    def lonlat(x, y):
        lo, la = A_WGS.transform(x0 + np.asarray(x, float) * 1000, y0 + (H - np.asarray(y, float)) * 1000)
        return np.asarray(lo), np.asarray(la)

    # transformación afín croquis <-> lon/lat (la usa el navegador para ubicar la malla IDW y leer el puntero)
    gx, gy = (a.ravel() for a in np.meshgrid(np.linspace(0, W + 1, 40), np.linspace(0, H + 1, 40)))
    lo, la = lonlat(gx, gy)
    A, B = np.c_[np.ones_like(gx), gx, gy], np.c_[np.ones_like(lo), lo, la]
    af = [np.linalg.lstsq(A, v, rcond=None)[0] for v in (lo, la)]
    inv = [np.linalg.lstsq(B, v, rcond=None)[0] for v in (gx, gy)]
    err = float(np.hypot((A @ af[0] - lo) * 111320 * np.cos(np.radians(la)), (A @ af[1] - la) * 110574).max())
    assert err < 25, f"la transformación afín se aleja {err:.0f} m"

    def reproyecta(c):
        if isinstance(c[0], (int, float)):
            x, y = A_WGS.transform(c[0], c[1])
            return [round(x, 5), round(y, 5)]
        return [reproyecta(p) for p in c]

    g = json.loads((RES / "valle_aburra_municipios.geojson").read_text(encoding="utf-8"))
    feats = [{"type": "Feature", "properties": {"nombre": f["properties"]["municipio"].title()},
              "geometry": {"type": f["geometry"]["type"], "coordinates": reproyecta(f["geometry"]["coordinates"])}}
             for f in g["features"]]
    faltan = {m["nombre"] for m in mapa["municipios"]} ^ {f["properties"]["nombre"] for f in feats}
    assert not faltan, f"municipios sin pareja entre el croquis y el GeoJSON: {faltan}"

    rio = [tuple(map(float, p.split(","))) for p in mapa["rio"].lstrip("M").split("L")]
    rlo, rla = lonlat(*zip(*rio))
    return {"af": [[float(v) for v in c] for c in af], "inv": [[float(v) for v in c] for c in inv],
            "mun": {"type": "FeatureCollection", "features": feats},
            "rio": [[round(float(a), 5), round(float(b), 5)] for a, b in zip(rlo, rla)], "error_afin_m": round(err, 1)}


def js(valor) -> str:
    return json.dumps(valor, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def main() -> None:
    mapa = json.loads((RES / "mapa_data.json").read_text(encoding="utf-8"))
    out = json.loads((RES / "html_data.json").read_text(encoding="utf-8"))
    geo = geometria(mapa)
    html = PLANTILLA.read_text(encoding="utf-8")
    for clave, valor in (("MAPA", mapa), ("OUT", out), ("GEO", geo)):
        marca = f"/*{clave}*/null"
        assert html.count(marca) == 1, f"la plantilla debe tener una sola marca {marca}"
        html = html.replace(marca, js(valor))
    plotly = WEB / "vendor" / "plotly.min.js"
    assert plotly.exists(), f"falta {plotly}"

    (WEB / "gemelo_clima.html").write_text(html, encoding="utf-8")
    DOCS.joinpath("vendor").mkdir(parents=True, exist_ok=True)
    (DOCS / "index.html").write_text(html, encoding="utf-8")
    shutil.copy2(plotly, DOCS / "vendor" / "plotly.min.js")
    echarts = WEB / "vendor" / "echarts.min.js"
    assert echarts.exists(), f"falta {echarts}"
    shutil.copy2(echarts, DOCS / "vendor" / "echarts.min.js")
    (DOCS / ".nojekyll").touch()
    print(f"web/gemelo_clima.html y docs/index.html: {len(html.encode()) / 1024:.0f} KB · "
          f"error de la transformación afín: {geo['error_afin_m']} m")


if __name__ == "__main__":
    main()
