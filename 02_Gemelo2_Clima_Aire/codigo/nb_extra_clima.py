"""Celdas B7 (mapa de calor con GeoPandas) y B8 (OR-Tools) del notebook del Gemelo 2."""
import re, textwrap
from pathlib import Path

def _lee(f):
    return Path(f).read_text(encoding="utf-8")

def _limpia(s):
    s = re.sub(r'^sys\.path\.insert.*$', '', s, flags=re.M)
    s = s.replace('from rutas import ruta_dataset\n', '')
    s = re.sub(r'^.*from (load_aire|clima_core) import.*$', '', s, flags=re.M)
    s = s.replace('DATA = ruta_dataset()', 'DATA = DATA_AIRE')
    s = s.replace('/tmp/mpio.geojson', 'mpio.geojson')
    return s

def _mapa(s):
    return re.sub(r'(?<!×)\bH\b', 'HY', s).replace('HY=round(HY, 2)', 'H=round(HY, 2)').replace('M["HY"]', 'M["H"]')

def _sin_main(s):
    cuerpo, _, main = s.partition('if __name__ == "__main__":\n')
    return cuerpo, textwrap.dedent(main)

def extras(md, code):
    md(r"""
# B7. Mapa de calor por zonas (croquis del Valle de Aburrá)
El profesor sugirió usar librerías geoespaciales de Python, entre ellas QGIS. **QGIS es una aplicación de escritorio (con una API de Python, PyQGIS, que exige instalar la aplicación completa)**; aquí se usa la misma pila que hay debajo de QGIS —GDAL, GEOS y PROJ— a través de **GeoPandas, Shapely y PyProj**, y se hace con ellas lo que se haría en QGIS:

| Operación en QGIS | Equivalente aquí |
|---|---|
| Reproyectar capa (EPSG:4326 → 3116) | `GeoDataFrame.to_crs("EPSG:3116")` |
| Unir atributos por ubicación | `geopandas.sjoin(..., predicate="within")` |
| Recortar | `geometry.intersection(ventana)` |
| Simplificar geometría | `geometry.simplify(60)` |
| Interpolación IDW | función `idw` (potencia 2) sobre una malla de 0,3 km |
| Estadística zonal | media de la malla dentro de cada municipio |

Los límites municipales vienen del Marco Geoestadístico Nacional (DANE, 2018). El **río Medellín** es un croquis esquemático trazado con puntos de referencia, no cartografía oficial. La figura se usa en el informe y el mismo mapa se programó de forma interactiva en `gemelo_clima.html`.
""")
    code(r"""
# Dependencias geoespaciales y capa de municipios (requiere conexión la primera vez)
import subprocess, sys, urllib.request
try:
    import geopandas, shapely, pyproj
except ImportError:
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "geopandas", "shapely", "pyproj", "openpyxl", "xlrd"], check=True)
    import geopandas, shapely, pyproj
if not Path("mpio.geojson").exists():
    urllib.request.urlretrieve("https://raw.githubusercontent.com/caticoa3/colombia_mapa/master/co_2018_MGN_MPIO_POLITICO.geojson", "mpio.geojson")
print("GeoPandas", geopandas.__version__, "| Shapely", shapely.__version__, "| PyProj", pyproj.__version__)
""")
    code("# ===== prepara_mapa.py: capas, reproyección, spatial join, recorte y climatología por estación =====\n" + _mapa(_limpia(_lee("prepara_mapa.py"))))
    cuerpo, main = _sin_main(_mapa(_limpia(_lee("mapa_estatico.py"))))
    code("# ===== mapa_estatico.py: IDW, estadística zonal y dibujo =====\n" + cuerpo)
    code(main)
    code(r"""
from IPython.display import Image, display
display(Image("figs_clima/b7_mapa_calor.png"))
RES["mapa"] = {"municipios": 10, "estaciones_con_datos": int(sum(e["datos"] for e in M["estaciones"])), "malla_km": 0.3, "idw_potencia": 2, "crs": "EPSG:3116"}
""")
    md(r"""
**Lectura del mapa.** A las 8:00 de un día laborable el promedio zonal es más alto en el sur del valle (Sabaneta ≈ 41 µg/m³, Itagüí ≈ 39, Caldas y La Estrella ≈ 38) y más bajo en el norte (Barbosa ≈ 23, Copacabana ≈ 27, Bello ≈ 29). En domingo y festivo el PM2.5 típico baja en todas las estaciones con datos, lo que apunta a las emisiones vehiculares como uno de los factores que separan un día laboral de uno festivo. La interpolación IDW es una **suposición espacial** (que dos puntos cercanos se parecen), no una medición: lejos de las estaciones, el valor es solo una estimación, por eso el mapa interactivo muestra también las estaciones.
""")
    md(r"""
# B8. Optimización con Google OR-Tools: ¿dónde aplicar la contingencia?
La pregunta cambia de «¿qué pasaría con una medida igual en todas partes?» (B6) a una decisión de **asignación con recursos limitados**: con un presupuesto $B$, ¿qué nivel de reducción de tráfico $r\in\{0,10,20,30\,\%\}$ conviene en cada zona?

**Modelo (mochila de elección múltiple, CP-SAT).** Variables binarias $x_{s,j}=1$ si la estación/zona $s$ recibe el nivel $j$.
- Cada zona recibe exactamente un nivel: $\sum_j x_{s,j}=1$.
- Presupuesto: $\sum_{s,j} c_{s,j}\,x_{s,j}\le B$.
- Objetivo: minimizar $\sum_{s,j} d_{s,j}\,x_{s,j}$, donde $d_{s,j}$ son los **días de excedencia esperados** que entrega el gemelo (300 escenarios) para la zona $s$ con reducción $j$.

Los costos $c_{s,j}$ son **ilustrativos** (proporcionales al tráfico de cada zona y al nivel); no son cifras oficiales. Se barre $B$ para obtener la frontera costo–beneficio.
""")
    code("H = pd.Timedelta(hours=1)   # (una hora; el mapa usó H para el alto)\n# ===== ortools_clima.py: gemelo → días esperados; CP-SAT → plan óptimo =====\n" + "try:\n    from ortools.sat.python import cp_model\nexcept ImportError:\n    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'ortools'], check=True)\n    from ortools.sat.python import cp_model\n" + _sin_main(_limpia(_lee("ortools_clima.py")))[0].replace("from ortools.sat.python import cp_model\n", ""))
    code(_sin_main(_limpia(_lee("ortools_clima.py")))[1])
    code(r"""
O = json.load(open("ortools_clima.json")); fr = pd.DataFrame(O["frontera"]); fr = fr.drop_duplicates("presupuesto")
uni_c = sum(c[2] for c in O["costo"]); uni_d = sum(e[2] for e in O["esperados"])
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
ax[0].plot(fr.presupuesto, fr.dias_esperados, "o-", ms=3, color="#2F64B8", label="Plan óptimo (OR-Tools)")
ax[0].scatter([uni_c], [uni_d], marker="x", s=90, color="#B23A2E", label="20 % en todas las zonas"); ax[0].set_xlabel("presupuesto (unidades)"); ax[0].set_ylabel("días de excedencia esperados"); ax[0].legend(); ax[0].set_title("Frontera costo–beneficio")
b = fr[fr.presupuesto.isin([0, 40, 100, 160])]; niv = np.array(O["niveles"]) * 100
w = .2
for k, (_, r) in enumerate(b.iterrows()): ax[1].bar(np.arange(8) + (k - 1.5) * w, [niv[j] for j in r.niveles], w, label=f"B = {int(r.presupuesto)}")
ax[1].set_ylim(0, 40); ax[1].set_xticks(range(8)); ax[1].set_xticklabels([f"Est. {e}" for e in O["estaciones"]], rotation=45); ax[1].set_ylabel("reducción de tráfico (%)"); ax[1].legend(ncol=4, loc="upper center"); ax[1].set_title("Dónde pone la medida el óptimo")
plt.tight_layout(); plt.savefig(FIG/"b8_ortools_contingencia.png", bbox_inches="tight"); plt.show()
i = (fr.presupuesto - uni_c).abs().idxmin()
print(f"Reducción uniforme 20 %: costo {uni_c}, días esperados {uni_d:.1f}")
print(f"Plan óptimo con presupuesto ≈ {int(fr.loc[i,'presupuesto'])}: días esperados {fr.loc[i,'dias_esperados']:.1f}")
RES["ortools_clima"] = {"base_dias": O["base"], "uniforme_20": {"costo": uni_c, "dias": uni_d}, "frontera": O["frontera"][::4]}
""")
    md(r"""
**Lectura.** Repartir la misma medida en todas las zonas es ineficiente: el óptimo la concentra donde hay más días por evitar por cada unidad de costo (la estación 48, con la mayor parte de los días de excedencia, y luego las 12, 25, 28 y 31) y deja sin medida las zonas que casi nunca exceden el límite (estaciones 3, 38 y 44). Con un presupuesto de unas 155 unidades (casi el de la reducción uniforme del 20 %, que cuesta 159) el plan óptimo deja **≈ 113 días de excedencia esperados frente a ≈ 123** de la medida uniforme, y con solo 100 unidades (37 % menos de presupuesto) ya llega a ≈ 125, es decir, casi lo mismo que la uniforme. Es el tipo de decisión que el gemelo permite probar antes de decretar una medida; el resultado depende de los costos, que aquí son supuestos, y de que la reducción de tráfico se traduzca en la reducción de PM2.5 que se modeló en B6.
""")
