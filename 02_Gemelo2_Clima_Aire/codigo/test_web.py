"""Pruebas del tablero web del Gemelo 2 (solo biblioteca estándar; también corren con pytest).

    python codigo/test_web.py

Las tablas cambian de filas (se reordenan con la hora, el umbral o el presupuesto), así que deben tener ancho de
columnas fijo: table-layout fixed (clase «fija»), un <colgroup> con anchos explícitos y una sola columna libre.
"""
import re
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
PLANTILLA = Path(__file__).with_name("plantilla_gemelo_clima.html")
WEB, DOCS = BASE / "web", BASE.parent / "docs"


def _tablas(html):
    return re.findall(r"<table\b[^>]*>.*?</table>", html, flags=re.S)


def test_tablas_con_ancho_fijo():
    html = PLANTILLA.read_text(encoding="utf-8")
    assert re.search(r"table\.fija\{table-layout:fixed\}", html), "falta la regla CSS table.fija{table-layout:fixed}"
    tablas = _tablas(html)
    assert len(tablas) >= 3
    for t in tablas:
        apertura = re.match(r"<table\b[^>]*>", t).group(0)
        ident = re.search(r'id="([^"]+)"', apertura).group(1)
        assert re.search(r'class="[^"]*\bfija\b', apertura), f"{ident}: sin clase fija"
        cols = re.findall(r"<col\b[^>]*>", re.search(r"<colgroup>(.*?)</colgroup>", t, flags=re.S).group(1))
        n_th = len(re.findall(r"<th\b", t))
        assert len(cols) == n_th, f"{ident}: {len(cols)} <col> para {n_th} encabezados"
        libres = [c for c in cols if "width" not in c]
        assert len(libres) == 1, f"{ident}: debe haber exactamente una columna sin ancho (hay {len(libres)})"


def test_celdas_largas_truncadas_con_title():
    html = PLANTILLA.read_text(encoding="utf-8")
    n = len(re.findall(r'<td class="trunc" title=', html))
    assert n >= len(_tablas(html)), f"cada tabla debe truncar su columna libre con title ({n} celdas para {len(_tablas(html))} tablas)"


def test_paginas_generadas():
    web = (WEB / "gemelo_clima.html").read_text(encoding="utf-8")
    assert web == (DOCS / "index.html").read_text(encoding="utf-8"), "docs/index.html no coincide con web/gemelo_clima.html: corre genera_web.py"
    for marca in ("/*MAPA*/null", "/*OUT*/null", "/*GEO*/null"):
        assert marca not in web, f"quedó la marca {marca} sin reemplazar"
    for carpeta in (WEB, DOCS):
        assert (carpeta / "vendor" / "plotly.min.js").stat().st_size > 1_000_000, f"falta Plotly en {carpeta}/vendor"
    assert (DOCS / ".nojekyll").exists()


if __name__ == "__main__":
    for nombre, f in list(globals().items()):
        if nombre.startswith("test_"):
            f(); print("ok", nombre)
