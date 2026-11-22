"""Mapa de calor por zonas del Valle de Aburrá (croquis) con GeoPandas / Shapely / PyProj.

QGIS no se puede instalar en este entorno; GeoPandas usa la misma pila (GDAL/GEOS/PROJ) y permite
hacer en Python lo que se haría en QGIS: reproyectar, unir espacialmente, recortar y calcular
estadísticas zonales. Salidas: mapa_data.json (para el HTML) y figs_clima/b7_mapa_calor.png.
"""
import json, sys
import numpy as np, pandas as pd, geopandas as gpd
from shapely.geometry import Point
from shapely.ops import unary_union
sys.path.insert(0, "."); from load_aire import leer_crudo, validar
from clima_core import FESTIVOS_2017

DATA = "/home/claude/eda_analysis_dataset_kaggle/Dataset"
MPIOS = ["MEDELLÍN", "BELLO", "BARBOSA", "ENVIGADO", "COPACABANA", "CALDAS", "ITAGÜÍ", "GIRARDOTA", "SABANETA", "LA ESTRELLA"]
CRS_M = "EPSG:3116"            # MAGNA-SIRGAS / Colombia Bogotá (metros)

g = gpd.read_file("/tmp/mpio.geojson"); g = g[g.DPTO_CNMBR.str.upper().str.contains("ANTIOQUIA") & g.MPIO_CNMBR.str.upper().isin(MPIOS)][["MPIO_CNMBR", "geometry"]]
g = g.rename(columns={"MPIO_CNMBR": "municipio"}).to_crs(CRS_M)
ubic = pd.read_excel(f"{DATA}/Ubicacion_Estaciones_PM2.5.xls")
est = gpd.GeoDataFrame(ubic, geometry=gpd.points_from_xy(ubic.Longitud, ubic.Latitud), crs="EPSG:4326").to_crs(CRS_M)
est = gpd.sjoin(est, g, how="left", predicate="within").drop(columns="index_right")
est["municipio"] = est.municipio.fillna("MEDELLÍN")
# ventana del valle (recorte del croquis): el área urbana, sin los corregimientos lejanos de Medellín
ven = gpd.GeoSeries([Point(-75.57, 6.255)], crs="EPSG:4326").to_crs(CRS_M).iloc[0]
minx, miny, maxx, maxy = gpd.GeoSeries([Point(-75.70, 6.06), Point(-75.30, 6.46)], crs="EPSG:4326").to_crs(CRS_M).total_bounds
from shapely.geometry import box
ventana = box(minx, miny, maxx, maxy)
gc = g.copy(); gc["geometry"] = g.geometry.intersection(ventana).simplify(60)
gc = gc[~gc.geometry.is_empty]
# croquis del río Medellín (esquemático): siguiendo el fondo del valle de norte a sur
rio_ll = [(-75.33, 6.43), (-75.40, 6.38), (-75.45, 6.355), (-75.50, 6.335), (-75.55, 6.30), (-75.565, 6.26), (-75.57, 6.22), (-75.585, 6.19), (-75.60, 6.16), (-75.625, 6.13), (-75.64, 6.10)]
rio = gpd.GeoSeries([gpd.points_from_xy(*zip(*rio_ll)).tolist() and __import__("shapely.geometry", fromlist=["LineString"]).LineString(rio_ll)], crs="EPSG:4326").to_crs(CRS_M).iloc[0]

# ---- climatología por estación (mes × tipo de día × hora) con datos validados
d, _ = leer_crudo(DATA); c, _ = validar(d)
c = c[["Fecha_Hora", "codigoSerial", "pm25"]].dropna()
dia = c.Fecha_Hora.dt.normalize()
c["tipo"] = np.where(dia.isin(FESTIVOS_2017) | (c.Fecha_Hora.dt.dayofweek == 6), 2, np.where(c.Fecha_Hora.dt.dayofweek == 5, 1, 0))
c["mes"] = c.Fecha_Hora.dt.month; c["hora"] = c.Fecha_Hora.dt.hour
clim = {}
for cod, gg in c.groupby("codigoSerial"):
    t = gg.groupby(["tipo", "hora"]).pm25.mean().unstack()                    # 3 × 24, todo el año
    tm = gg.groupby(["mes", "tipo", "hora"]).pm25.mean()
    clim[int(cod)] = dict(anual=[[round(v, 1) if v == v else None for v in t.reindex(range(3)).reindex(columns=range(24)).loc[k]] for k in range(3)],
                          mensual={int(m): [[round(tm.get((m, k, h), np.nan), 1) if (m, k, h) in tm.index else None for h in range(24)] for k in range(3)] for m in range(1, 13)})
dm = c.groupby(["codigoSerial", "mes", c.Fecha_Hora.dt.normalize()]).pm25.agg(["mean", "count"]).reset_index(); dm = dm[dm["count"] >= 18]
exc = dm.assign(e=dm["mean"] > 37).groupby(["codigoSerial", "mes"]).e.mean().unstack()
for cod in clim: clim[cod]["excede"] = [round(float(exc.loc[cod, m]), 3) if cod in exc.index and m in exc.columns and exc.loc[cod, m] == exc.loc[cod, m] else None for m in range(1, 13)]

# ---- salida para SVG: coordenadas en km relativas a la esquina suroeste
X0, Y0 = ventana.bounds[0], ventana.bounds[1]; W, H = (ventana.bounds[2] - X0) / 1000, (ventana.bounds[3] - Y0) / 1000
def path(geom):
    polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
    out = []
    for p in polys:
        if p.geom_type != "Polygon": continue
        for ring in [p.exterior] + list(p.interiors):
            out.append("M" + "L".join(f"{(x - X0) / 1000:.2f},{H - (y - Y0) / 1000:.2f}" for x, y in ring.coords) + "Z")
    return "".join(out)
mun = [dict(nombre=r.municipio.title(), d=path(r.geometry), area_km2=round(r.geometry.area / 1e6, 1)) for r in gc.itertuples()]
riov = rio.intersection(ventana)
rio_d = "M" + "L".join(f"{(x - X0) / 1000:.2f},{H - (y - Y0) / 1000:.2f}" for x, y in riov.coords)
estv = [dict(cod=int(r.Codigo), nombre=r.Estacion.split(" - ")[-1][:42], municipio=r.municipio.title(), x=round((r.geometry.x - X0) / 1000, 2), y=round(H - (r.geometry.y - Y0) / 1000, 2),
             lon=r.Longitud, lat=r.Latitud, datos=int(r.Codigo) in clim, anual8=int(r.Codigo) in (3, 12, 25, 28, 31, 38, 44, 48)) for r in est.itertuples()]
json.dump(dict(W=round(W, 2), H=round(H, 2), municipios=mun, rio=rio_d, estaciones=estv, clim={str(k): v for k, v in clim.items()}), open("mapa_data.json", "w"), ensure_ascii=False, separators=(",", ":"))
est.assign(x=lambda x: x.geometry.x, y=lambda x: x.geometry.y)[["Codigo", "municipio", "x", "y"]].to_csv("estaciones_proyectadas.csv", index=False)
gc.to_file("valle_aburra_municipios.geojson", driver="GeoJSON")
print("W×H km:", round(W, 1), round(H, 1), "| municipios:", len(mun), "| estaciones:", len(estv), "| con datos:", sum(e['datos'] for e in estv), "| tamaño JSON KB:", round(len(open("mapa_data.json").read()) / 1024))
print(est[["Codigo", "municipio"]].to_string())
