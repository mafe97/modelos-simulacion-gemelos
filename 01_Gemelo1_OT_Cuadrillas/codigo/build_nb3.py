import nbformat as nbf
from pathlib import Path

nb = nbf.v4.new_notebook()
C = []
md = lambda s: C.append(nbf.v4.new_markdown_cell(s.strip("\n")))
code = lambda s: C.append(nbf.v4.new_code_cell(s.strip("\n")))
src = lambda f: Path(f).read_text(encoding="utf-8")

md(r"""
# Taller Final · Gemelos digitales
## Parte A — Gemelo digital de la programación de cuadrillas · Parte C — Teoría del caos

**Curso:** Modelos y Simulación · **Docente:** Miguel A. Becerra, PhD · **Entrega:** 25 de noviembre de 2026
**Continuidad:** Taller 1 (caracterización de la incertidumbre) y Taller 2 (Montecarlo, sensibilidad y lógica difusa).

**Reproducibilidad.** Semilla de la "realidad" sintética: 42 (y 2026xxxx en las réplicas); semilla del gemelo: 777; réplicas de optimización 100000–100199 (entrenamiento) y 200000–200999 (prueba, nunca usadas para elegir parámetros). Archivos: `03_planificacion_caso_3_meses_2025.csv`, `04_resultados_caso_3_meses_2025.csv` (solo calibración), `05_cuadrillas.csv`, `06_calendario.csv`, `07_eventos_ans.csv` y, para la validación temporal, `01_planificacion_OT_completa.csv` y `02_resultados_historicos_SEPARADOS.csv` (año 2026). Todos los resultados son **simulados** con datos sintéticos pedagógicos.

**Idea central (laboratorio del profesor).** Un gemelo digital es *sistema identificado + datos actualizados + modelo validado para una decisión*. Aquí el sistema es la operación de 40 cuadrillas; el gemelo mantiene una copia sincronizada del estado (OT abiertas, vencimientos, cuadrillas) y, antes de intervenir, experimenta con varias reglas de programación sobre los mismos futuros posibles.
""")

code(r"""
import sys, time, json, warnings, os
from pathlib import Path
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from scipy import stats
from scipy.integrate import solve_ivp
warnings.filterwarnings("ignore")
sys.path.insert(0, ".")
# Carpeta de datos: data/ junto al notebook, la carpeta actual o /content en Colab.
REQ = ["01_planificacion_OT_completa.csv", "02_resultados_historicos_SEPARADOS.csv", "03_planificacion_caso_3_meses_2025.csv",
       "04_resultados_caso_3_meses_2025.csv", "05_cuadrillas.csv", "06_calendario.csv", "07_eventos_ans.csv"]
_ok = lambda d: all((Path(d) / f).exists() for f in REQ)
DATA = next((d for d in ["data", ".", "/content/data", "/content", "01_Gemelo1_OT_Cuadrillas/data"] if _ok(d)), None)
if DATA is None and "google.colab" in sys.modules:
    from google.colab import files            # Colab: subir los 7 CSV de la carpeta data/ del repositorio
    print("Sube los 7 CSV de 01_Gemelo1_OT_Cuadrillas/data/:", ", ".join(REQ))
    Path("data").mkdir(exist_ok=True)
    for nombre, contenido in files.upload().items():
        (Path("data") / Path(nombre).name).write_bytes(contenido)
    DATA = "data" if _ok("data") else None
if DATA is None:
    raise FileNotFoundError("Faltan CSV de datos. Abre el notebook desde 01_Gemelo1_OT_Cuadrillas/ (usa su carpeta data/) "
                            "o, en Colab, sube estos archivos a /content/data: " + ", ".join(REQ))
print("Datos leídos de:", Path(DATA).resolve())
FIG = Path("figs"); FIG.mkdir(exist_ok=True)
plt.rcParams.update({"figure.dpi": 110, "axes.grid": True, "grid.alpha": .3, "axes.spines.top": False, "axes.spines.right": False})
N_TEST = int(os.environ.get("QUICK", 1000))
RES = {}
""")

md("## Código del modelo\nLos módulos `calib.py` (calibración del Taller 2), `fuzzy_ot.py` (índice difuso del Taller 2) y `twin_core.py` (motor del gemelo) se incluyen a continuación para que el notebook sea autocontenido.")
for f in ["calib.py", "fuzzy_ot.py", "ortools_opt.py", "twin_core.py"]:
    s_ = src(f).replace("from calib import leer, calibrar, ESPS, SUBZ\n", "").replace("    from fuzzy_ot import inferir\n", "").replace("                from ortools_opt import planificar\n", "")
    if f == "ortools_opt.py":
        s_ = s_.replace("from ortools.sat.python import cp_model", "try:\n    from ortools.sat.python import cp_model\nexcept ImportError:\n    import subprocess, sys; subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'ortools'], check=True)\n    from ortools.sat.python import cp_model")
    code(f"# ===== {f} =====\n" + s_)
code(r"""
P, aux, D = construir_parametros(DATA)
print("OT en el pool de bootstrap:", len(P["pool"]["target"]), "| cuadrillas:", P["crew_esp"].size)
print("Tiempo extra entre bases de subzonas (min):"); print(pd.DataFrame(P["extra_sub_min"].round(0), index=SUBZ, columns=SUBZ))
""")

# ---------------------------------------------------------------- A1
md(r"""
# A1. Cómo se modeló cada variable

El gemelo reutiliza la calibración del Taller 2 (validada con AIC, KS y QQ) y agrega las variables propias de un gemelo operativo: estado sincronizado, disponibilidad de cuadrillas, apoyo entre subzonas y la regla de programación. La columna **"momento"** separa lo que se conoce antes de programar (entrada del gemelo) de lo que solo se conoce después (calibración).
""")
code(r"""
a_, b_ = P["inc_logit"]
tabla = pd.DataFrame([
 ["Llegadas de OT por día", "Aleatoria", f"Binomial negativa: media {P['lam_lunes']:.0f} el lunes y {P['lam_otro']:.0f} los demás días; r = {P['nb_r']:.0f} (sobredispersión)", "Conteos diarios de liberación del archivo 03", "Antes"],
 ["Atributos de cada OT", "Aleatoria (bootstrap)", "Remuestreo de OT reales aptas: especialidad, subzona, municipio, complejidad, tiempo planeado, prioridad y días ANS", "Archivo 03", "Antes"],
 ["Días restantes del ANS", "Parámetro por OT", "dias_restantes_ans menos extensiones registradas después de programar (corrección de fuga, 70 OT)", "Archivos 03 y 07", "Antes"],
 ["Tiempo de servicio", "Aleatoria", "planeado × exp(N(μ, σ)) según complejidad (lognormal multiplicativa)", "04: KS = 0,008, mejor de 4 candidatas", "Después (calibración)"],
 ["Tiempo de desplazamiento", "Aleatoria", f"media del municipio × Gamma(k = {P['desp_k']:.1f}); + tiempo entre bases si apoya otra subzona", "04 (R² = 0,957) y coordenadas de 05", "Después (calibración)"],
 ["Kilómetros", "Derivada", "desplazamiento × velocidad media por tipo de dirección", "04", "Después"],
 ["Incidente", "Aleatoria", f"Bernoulli con logit(p) = {a_:.2f} + {b_:.3f} × posición de la OT en la jornada (fatiga)", "04: prueba de razón de verosimilitud", "Después"],
 ["Visita fallida", "Aleatoria", f"Bernoulli {P['p_fallo'][0]:.1%} ({P['p_fallo'][1]:.1%} con incidente); la OT vuelve al día siguiente", "04", "Después"],
 ["Disponibilidad diaria de cada cuadrilla", "Aleatoria", "Bernoulli p = 0,96 (ausencias, daños, capacitaciones)", "Supuesto ilustrativo (no hay registro); se analiza en sensibilidad", "Antes del día"],
 ["Capacidad de la jornada", "Parámetro", "540 min; una OT se asigna solo si traslado esperado + tiempo planeado caben en lo que queda", "05", "Antes"],
 ["Compatibilidad", "Restricción", "Misma especialidad siempre; misma subzona salvo apoyo inter-subzona (regla optimizada)", "05", "Antes"],
 ["Costo", "Derivada", "13.218 + 1,02·h·tarifa_h + 0,97·km·tarifa_km por visita (R² = 0,997)", "04 y 05", "Después"],
 ["Regla de programación", "Decisión", "FIFO, aleatoria, vencimiento, menor duración, menor holgura, difusa y optimizada", "Laboratorio del profesor + Taller 2", "Decisión"],
 ["Estado del gemelo", "Estado", "OT abiertas con su vencimiento, intentos y disponibilidad; día de la última sincronización", "Sistema de información (simulado)", "Sincronización"],
], columns=["Variable", "Tipo", "Cómo se modeló", "Evidencia / fuente", "Momento"])
tabla.to_csv("tabla_variables.csv", index=False)
tabla
""")

# ---------------------------------------------------------------- A2
md(r"""
# A2. Arquitectura del gemelo

```
   REALIDAD (operación)                       GEMELO DIGITAL
   semilla 42, dados desconocidos     ──►  1. Sincronizar: copia OT abiertas, vencimientos,
   llegan OT, cuadrillas trabajan            intentos y día (sin conocer los tiempos reales)
        ▲                                   2. Experimentar: 30 futuros posibles × 7 reglas,
        │                                      mismos futuros para todas (números comunes)
        │                                   3. Decidir: regla con menor incumplimiento esperado
        └────────── 4. Aplicar la regla al día siguiente ◄──┘
                    5. Evaluar: ¿la decisión mejoró lo observado?
```
- La **realidad** es una simulación con su propia semilla: sus tiempos reales están ocultos para el gemelo, igual que en una obra real.
- El gemelo solo ve lo que reportaría un sistema de información; cuando experimenta, vuelve a sortear los tiempos de las OT abiertas y las llegadas futuras.
- Si no se sincroniza, la copia envejece: sus decisiones se basan en un estado que ya no existe (se mide en A6).

### Las reglas
| Regla | Orden de atención | Papel |
|---|---|---|
| FIFO | La recibida primero | **Línea base 1** |
| Aleatoria | Al azar entre las compatibles | **Línea base 2** |
| Vencimiento | Menor fecha límite (EDD) | Laboratorio |
| Menor duración | Menor traslado + servicio estimado | Laboratorio |
| Menor holgura | Días restantes − duración estimada | Laboratorio |
| Difusa | Mayor índice de urgencia Mamdani (Taller 2) | Integración prometida en el Taller 2 |
| **Optimizada** | 1) OT a ≤ θ días de vencer, por vencimiento y cercanía; 2) resto por traslado ponderado; 3) si una cuadrilla no tiene nada que hacer en su subzona, apoya otra subzona de su especialidad sumando el traslado entre bases | Propuesta |
""")

# ---------------------------------------------------------------- A3 optimization
md(r"""
# A3. Optimización por simulación de la regla propuesta

Los parámetros de la regla optimizada (umbral θ de días, peso del desplazamiento w y apoyo entre subzonas) se eligieron con una búsqueda en malla sobre **200 semanas de entrenamiento** (semillas 100000–100199). La evaluación final se hace después sobre **1.000 semanas de prueba distintas**, para no premiar el sobreajuste.
""")
code(r"""
grid = pd.read_csv("grid_optimizada.csv") if Path("grid_optimizada.csv").exists() else None
if grid is None:
    import itertools
    TRAIN = range(100000, 100200); rows = []
    for th, w, ay in itertools.product([0, 1, 2, 3, 5], [0.0, 0.5, 1.0, 2.0], [False, True]):
        k = pd.DataFrame([correr_ventana(P, "OPTIMIZADA", s, cfg={"theta": th, "w_desp": w, "ayuda": ay}) for s in TRAIN])
        rows.append(dict(theta=th, w_desp=w, ayuda=ay, incumpl=k.incumpl.mean(), completadas=k.completadas.mean(), costo_por_ot=k.costo_por_ot.mean(), min_desplaz=k.min_desplaz.mean()))
    grid = pd.DataFrame(rows); grid.to_csv("grid_optimizada.csv", index=False)
print("Mejores 6 combinaciones (entrenamiento):"); display(grid.sort_values("incumpl").head(6).round(3))
print("Mejor sin apoyo entre subzonas:"); display(grid[~grid.ayuda].sort_values("incumpl").head(3).round(3))
print("Configuración elegida (compromiso ANS–costo):", CFG_OPT)
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
for ay, mk in [(False, "o"), (True, "s")]:
    g = grid[grid.ayuda == ay]
    for w in sorted(g.w_desp.unique()):
        h = g[g.w_desp == w]; ax[0].plot(h.theta, h.incumpl, marker=mk, label=f"w={w} · {'con' if ay else 'sin'} apoyo")
ax[0].set(xlabel="θ (días para considerar urgente)", ylabel="incumplimiento medio", title="Búsqueda en malla (entrenamiento)"); ax[0].legend(fontsize=7, ncol=2)
ax[1].scatter(grid.costo_por_ot/1e3, grid.incumpl, c=grid.ayuda.map({True: "C1", False: "C0"}))
ax[1].set(xlabel="costo por OT (miles COP)", ylabel="incumplimiento", title="Compromiso costo–ANS (naranja = con apoyo)")
plt.tight_layout(); plt.savefig(FIG/"a3_grid.png", bbox_inches="tight"); plt.show()
RES["grid_top"] = grid.sort_values("incumpl").head(6).round(4).to_dict("records")
""")
md("**Lectura.** El umbral θ y el peso del desplazamiento cambian poco el resultado; lo que mueve la aguja es **permitir que una cuadrilla ociosa apoye otra subzona de su especialidad**. Eso es exactamente lo que el Taller 2 había detectado: el problema es tanto de cantidad como de ubicación de las cuadrillas. Se elige θ = 2, w = 1 con apoyo: queda a 0,002 del mejor incumplimiento con un costo por OT menor.")

# ---------------------------------------------------------------- A4 evaluation
md(r"""
# A4. Evaluación con 1.000 semanas de prueba (números aleatorios comunes)
Cada semana de prueba incluye un día de inventario inicial y cinco días de llegadas; todas las reglas enfrentan la misma semana.
""")
code(r"""
t0 = time.time(); filas = []
TEST = range(200000, 200000 + N_TEST)
for s in TEST:
    for r in RULES:
        k = correr_ventana(P, r, s, cfg=CFG_OPT if r == "OPTIMIZADA" else None); k.update(regla=r, rep=s); filas.append(k)
mc = pd.DataFrame(filas); mc.to_csv("mc_reglas_test.csv", index=False)
print(f"{N_TEST} semanas × {len(RULES)} reglas en {time.time()-t0:.0f} s")
def p(x, q): return np.percentile(x, q)
tab = mc.groupby("regla").agg(incumpl_media=("incumpl", "mean"), incumpl_P50=("incumpl", "median"), incumpl_P95=("incumpl", lambda x: p(x, 95)),
      P_incumpl_mayor_15=("incumpl", lambda x: (x > .15).mean()), completadas=("completadas", "mean"), abiertas_vencidas=("abiertas_vencidas", "mean"),
      min_desplaz=("min_desplaz", "mean"), costo_semana_M=("costo", lambda x: x.mean()/1e6), costo_por_ot=("costo_por_ot", "mean"), utilizacion=("utilizacion", "mean"), apoyos=("ayudas", "mean")).reindex(RULES)
display(tab.round(3)); tab.to_csv("tabla_reglas.csv")
RES["tabla_reglas"] = tab.round(4).reset_index().to_dict("records")
w = mc.pivot(index="rep", columns="regla", values="incumpl")
dif = pd.DataFrame({r: [(w[r]-w["FIFO"]).mean(), ((w[r]-w["FIFO"]) < 0).mean(), (w[r]-w["ALEATORIA"]).mean()] for r in RULES}, index=["Δ vs FIFO", "% semanas mejor que FIFO", "Δ vs aleatoria"]).T
display(dif.round(3)); RES["diferencias"] = dif.round(4).reset_index().to_dict("records")
fig, ax = plt.subplots(1, 3, figsize=(16, 4.2))
cols = {r: c for r, c in zip(RULES, ["#7C93A8", "#B9C2C9", "#2F64B8", "#0E8C7A", "#8E6CC0", "#B07A2A", "#C8641A"])}
ax[0].boxplot([mc[mc.regla == r].incumpl for r in RULES], showfliers=False, patch_artist=True)
ax[0].set_xticks(range(1, len(RULES)+1)); ax[0].set_xticklabels([r.replace("_", "\n") for r in RULES], fontsize=7); ax[0].set_title("Incumplimiento ANS por semana")
for r in RULES:
    g = mc[mc.regla == r]; ax[1].scatter(g.costo_por_ot.mean()/1e3, g.incumpl.mean(), s=120, color=cols[r], edgecolor="k", label=r)
ax[1].set(xlabel="costo por OT (miles COP)", ylabel="incumplimiento medio", title="Compromiso costo–ANS"); ax[1].legend(fontsize=7)
for r in ["FIFO", "ALEATORIA", "OPTIMIZADA"]:
    ax[2].hist(mc[mc.regla == r].incumpl, bins=40, alpha=.5, color=cols[r], label=r, density=True)
ax[2].set_title("Distribución semanal (líneas base vs optimizada)"); ax[2].legend()
plt.tight_layout(); plt.savefig(FIG/"a4_reglas.png", bbox_inches="tight"); plt.show()
""")
md(r"""
**Interpretación.** Frente a las dos líneas base, la regla optimizada reduce el incumplimiento y completa más OT por semana, con un costo por OT similar. La regla de menor duración es la más barata (prioriza lo cercano y corto), pero deja vencer las OT largas o lejanas; la aleatoria es la peor en ANS. Como todas las reglas vieron las mismas semanas, la diferencia es atribuible a la regla dentro del modelo.
""")

# ---------------------------------------------------------------- A5 twin loop
md(r"""
# A5. El gemelo en operación: sincronizar → experimentar → decidir → aplicar
Se simulan **20 días hábiles** de una realidad con su propia semilla. Para este experimento se usa la **jornada efectiva observada en los datos (≈ 850 min)**: el histórico muestra 4,9 OT y 851 minutos por cuadrilla al día, y un gemelo debe reproducir el sistema tal como opera. Con la jornada nominal de 540 min la operación colapsa con cualquier regla (sección A5). Se comparan cuatro formas de operar ante **la misma realidad**:
1. FIFO fija todo el periodo (línea base).
2. Aleatoria fija (línea base).
3. Optimizada fija.
4. **Gemelo adaptativo:** cada mañana sincroniza, experimenta 3 días hacia adelante con 20 futuros por regla y aplica la mejor.

Se repite con 6 realidades distintas para no depender de una sola.
""")
code(r"""
DIAS, REALIDADES = 20, [42, 43, 44, 45, 46, 47]
EXTRA = 310    # jornada efectiva observada en los datos ≈ 850 min (540 + 310)
CFGS = {"OPTIMIZADA": CFG_OPT}
def operar_fijo(seed, regla):
    R = Realidad(P, seed, extra_min=EXTRA)
    for d in range(DIAS): R.avanzar(regla, CFGS.get(regla))
    return pd.DataFrame(R.historial)
def operar_gemelo(seed, cada=1, reps=20, horizonte=3, reglas=RULES):
    R, G = Realidad(P, seed, extra_min=EXTRA), Gemelo(P, 777); elegidas = []; regla = "FIFO"
    for d in range(DIAS):
        if d % cada == 0:
            G.sincronizar(R.observar())
            res = G.experimentar(reglas, horizonte=horizonte, reps=reps, cfgs=CFGS, extra_min=EXTRA)
            regla, _ = Gemelo.decidir(res)
        elegidas.append(regla); R.avanzar(regla, CFGS.get(regla))
    h = pd.DataFrame(R.historial); h["elegida"] = elegidas; return h
t0 = time.time(); runs = []
for s in REALIDADES:
    for nombre, f in [("FIFO fija", lambda s: operar_fijo(s, "FIFO")), ("Aleatoria fija", lambda s: operar_fijo(s, "ALEATORIA")),
                      ("Optimizada fija", lambda s: operar_fijo(s, "OPTIMIZADA")), ("Gemelo diario", lambda s: operar_gemelo(s, 1))]:
        h = f(s); h["modo"] = nombre; h["realidad"] = s; runs.append(h)
loop = pd.concat(runs); loop.to_csv("gemelo_operacion.csv", index=False)
print(f"Operación de {len(REALIDADES)} realidades × 4 modos en {time.time()-t0:.0f} s")
por = loop.groupby(["modo", "realidad"]).agg(completadas=("completadas", "sum"), terminadas_tarde=("completadas_tarde", "sum"),
      abiertas_final=("abiertas", "last"), abiertas_vencidas_final=("abiertas_vencidas", "last"), costo_M=("costo", lambda x: x.sum()/1e6))
por["deuda_ANS"] = por.terminadas_tarde + por.abiertas_vencidas_final
por["costo_por_ot"] = por.costo_M * 1e6 / por.completadas
res_loop = por.groupby("modo").mean()
base_fifo = por.xs("FIFO fija", level="modo").deuda_ANS
res_loop["deuda_vs_FIFO_%"] = [100 * (por.xs(m, level="modo").deuda_ANS / base_fifo - 1).mean() for m in res_loop.index]
display(res_loop.round(2)); RES["operacion"] = res_loop.round(3).reset_index().to_dict("records")
eleg = loop[loop.modo == "Gemelo diario"].elegida.value_counts(normalize=True); print("Reglas elegidas por el gemelo:"); print(eleg.round(3))
RES["elegidas"] = eleg.round(3).to_dict()
fig, ax = plt.subplots(1, 2, figsize=(13, 4))
for modo, c in zip(["FIFO fija", "Aleatoria fija", "Optimizada fija", "Gemelo diario"], ["#7C93A8", "#B9C2C9", "#C8641A", "#16212A"]):
    g = loop[loop.modo == modo].groupby("dia")[["abiertas_vencidas", "completadas"]].mean()
    gg = loop[loop.modo == modo].groupby(["realidad"]).apply(lambda h: (h.completadas_tarde.cumsum() + h.abiertas_vencidas).values).mean()
    ax[0].plot(range(DIAS), gg, color=c, label=modo, lw=2); ax[1].plot(g.index, g.completadas.cumsum(), color=c, label=modo, lw=2)
ax[0].set(xlabel="día hábil", ylabel="terminadas tarde + abiertas vencidas", title="Deuda de ANS acumulada"); ax[0].legend()
ax[1].set(xlabel="día hábil", ylabel="OT completadas acumuladas", title="Producción acumulada")
plt.tight_layout(); plt.savefig(FIG/"a5_operacion.png", bbox_inches="tight"); plt.show()
""")
md(r"""
**Lectura.** La *deuda de ANS* suma las OT terminadas tarde y las que siguen abiertas ya vencidas al cierre, para no premiar a una regla que simplemente deja de atender las vencidas (la aleatoria termina pocas tarde porque abandona las viejas). Con esa métrica el gemelo y la regla optimizada reducen la deuda frente a las dos líneas base y producen más OT. El gemelo elige casi siempre la regla optimizada y cambia a otra cuando el estado sincronizado lo justifica; que coincida con la optimizada fija confirma que esa regla es robusta. Aun con 850 min el pendiente crece: la capacidad sigue siendo la restricción de fondo.
""")

# ---------------------------------------------------------------- A6 staleness + resources
md("# A6. ¿Qué pasa si el gemelo no se sincroniza? y experimento de recursos")
code(r"""
t0 = time.time(); st = []
for cada in [1, 5, 20]:
    for s in REALIDADES[:4]:
        h = operar_gemelo(s, cada=cada); st.append(dict(cada=cada, realidad=s, deuda_ANS=h.completadas_tarde.sum() + h.abiertas_vencidas.iloc[-1], completadas=h.completadas.sum(), abiertas_final=h.abiertas.iloc[-1]))
st = pd.DataFrame(st).groupby("cada").mean().drop(columns="realidad"); st.index.name = "sincroniza cada (días)"
display(st.round(1)); RES["sincronizacion"] = st.round(2).reset_index().to_dict("records"); print(f"{time.time()-t0:.0f} s")
""")
md("Sincronizar con menos frecuencia deja al gemelo decidiendo sobre una copia vieja: con cada 20 días equivale a escoger una regla una sola vez al inicio. En este caso la diferencia es pequeña (la deuda sube cerca de 2 % al pasar de diario a una sola vez) porque el gemelo casi siempre llega a la misma regla, la optimizada; el valor de sincronizar crece cuando las condiciones cambian a mitad del periodo (un pico de llegadas, ausencias masivas), que es justo cuando una regla fija deja de ser la mejor. (Esta prueba usa 4 de las 6 realidades, por eso su deuda no coincide exactamente con la tabla anterior.)")
code(r"""
def asignar_cuadrillas(total, pesos, minimo=1):
    pesos = np.asarray(pesos, float); base = np.where(pesos > 0, minimo, 0); libre = total - base.sum()
    cuota = pesos / pesos.sum() * libre; ent = np.floor(cuota).astype(int); falta = libre - ent.sum()
    ent[np.argsort(-(cuota - ent))[:falta]] += 1
    return base + ent
crews0 = pd.Series(1, index=pd.MultiIndex.from_arrays([P["crew_esp"], P["crew_sub"]])).groupby(level=[0, 1]).sum()
pool = P["pool"]; carga = pd.Series(pool["target"] + pool["desp_est"]).groupby([pool["esp"], pool["sub"]]).sum()
def plantilla(total_por_esp):
    ce, cs = [], []
    for e in range(len(ESPS)):
        pesos = np.array([carga.get((e, s), 0) for s in range(len(SUBZ))], float)
        n = asignar_cuadrillas(total_por_esp[e], pesos, minimo=1)
        for s in range(len(SUBZ)): ce += [e]*n[s]; cs += [s]*n[s]
    return np.array(ce), np.array(cs)
tot = {e: int((P["crew_esp"] == e).sum()) for e in range(len(ESPS))}
carga_e = np.array([carga[e].sum() for e in range(len(ESPS))])
ESC = {"Actual (40)": None, "Rebalanceo (40)": plantilla(tot),
       "+10 por carga (50)": plantilla(dict(enumerate(asignar_cuadrillas(50, carga_e, minimo=5)))),
       "+20 por carga (60)": plantilla(dict(enumerate(asignar_cuadrillas(60, carga_e, minimo=5))))}
rr = []
for nombre, cr in ESC.items():
    for r in ["FIFO", "OPTIMIZADA"]:
        k = pd.DataFrame([correr_ventana(P, r, s, cfg=CFG_OPT if r == "OPTIMIZADA" else None, crews=cr) for s in range(300000, 300300)])
        rr.append(dict(escenario=nombre, regla=r, incumpl=k.incumpl.mean(), completadas=k.completadas.mean(), costo_semana_M=k.costo.mean()/1e6, costo_por_ot=k.costo_por_ot.mean(), utilizacion=k.utilizacion.mean()))
rec = pd.DataFrame(rr); display(rec.round(3)); RES["recursos"] = rec.round(4).to_dict("records")
""")

# ---------------------------------------------------------------- A7 validation 2026
md(r"""
# A7. Validación temporal con 2026 (datos que el modelo nunca vio)
El gemelo se calibró con el caso de 2025. Un gemelo útil debe seguir describiendo la operación con datos posteriores. Se comparan las distribuciones calibradas contra las OT ejecutadas en 2026 de la base completa (archivos 01 y 02).
""")
code(r"""
a = pd.read_csv(f"{DATA}/01_planificacion_OT_completa.csv", encoding="utf-8-sig", low_memory=False)
b = pd.read_csv(f"{DATA}/02_resultados_historicos_SEPARADOS.csv", encoding="utf-8-sig", low_memory=False)
v26 = a[a.anio_programacion == 2026].merge(b, on="id_ot"); v26 = v26[v26.ejecutada == 1]
sp = P["serv_param"]
lr = np.log(v26.tiempo_servicio_real_min / v26.tiempo_target_min)
filas = []
for cpx, g in v26.assign(lr=lr).groupby("complejidad_sintetica"):
    mu, sd = sp.loc[cpx, "mean"], sp.loc[cpx, "std"]
    ks = stats.kstest((g.lr - mu)/sd, "norm").statistic
    filas.append(["Servicio · " + cpx, f"μ={mu:.3f} σ={sd:.3f}", f"μ={g.lr.mean():.3f} σ={g.lr.std():.3f}", round(ks, 4)])
mun_mean = aux["vis"].groupby(["municipio", "tipo_direccion"]).tiempo_desplazamiento_min.mean()
pred = v26.set_index(["municipio", "tipo_direccion"]).index.map(mun_mean.to_dict().get)
ok = ~pd.isna(pred); err = (v26.tiempo_desplazamiento_min.values[ok] / np.array(pred[ok], float))
filas.append(["Desplazamiento / media 2025 del municipio", "media 1,000", f"media {err.mean():.3f}", round(stats.kstest(err, stats.gamma(P['desp_k'], scale=1/P['desp_k']).cdf).statistic, 4)])
filas.append(["Tasa de incidentes por visita", f"{aux['vis'].incidente.mean():.4f}", f"{v26.incidente.mean():.4f}", "—"])
sem26 = a[(a.anio_programacion == 2026)].assign(f=pd.to_datetime(a.fecha_programacion)).groupby(pd.Grouper(key="f", freq="W")).size()
filas.append(["OT liberadas por semana", f"{(P['lam_lunes'] + 4*P['lam_otro']):.0f}", f"{sem26[sem26 > 50].mean():.0f} (mediana {sem26[sem26>50].median():.0f})", "—"])
val = pd.DataFrame(filas, columns=["Variable", "Calibrado 2025", "Observado 2026", "KS (estandarizado)"])
display(val); val.to_csv("validacion_2026.csv", index=False); RES["validacion_2026"] = val.to_dict("records")
""")
md("Si los parámetros de 2026 caen cerca de los de 2025 y el KS se mantiene bajo, el gemelo puede seguir operando sin recalibrar; si una variable se desvía (por ejemplo, el volumen semanal), es la señal para recalibrar ese componente. Esta es la diferencia entre una simulación y un gemelo: el gemelo se valida y se actualiza continuamente.")

from nb_extra_a8 import extras
extras(md, code)

# ---------------------------------------------------------------- C chaos
md(r"""
# Parte C (opcional). Teoría del caos

Un sistema caótico es **determinista** (sin azar) pero **sensible a las condiciones iniciales**: dos estados casi idénticos se separan exponencialmente, a una tasa medida por el **exponente de Lyapunov** λ. Si λ > 0, el horizonte en que una predicción sirve es aproximadamente $T \approx \frac{1}{\lambda}\ln\frac{\text{tolerancia}}{\text{error inicial}}$. Esto conecta directamente con los gemelos digitales: **por eso el gemelo debe re-sincronizarse con datos**, y por eso se predice con conjuntos de escenarios (Montecarlo) y no con una sola corrida.

## C1. Sistema de Lorenz (1963): el origen meteorológico del "efecto mariposa"
$\dot x = \sigma(y-x),\; \dot y = x(\rho - z) - y,\; \dot z = xy - \beta z$, con σ = 10, ρ = 28, β = 8/3.
""")
code(r"""
def lorenz(t, s, sig=10, rho=28, beta=8/3):
    x, y, z = s; return [sig*(y-x), x*(rho-z)-y, x*y-beta*z]
T = np.linspace(0, 40, 8001)
s0 = np.array([1.0, 1.0, 1.0]); eps = 1e-8
A = solve_ivp(lorenz, (0, 40), s0, t_eval=T, rtol=1e-10, atol=1e-12).y
B = solve_ivp(lorenz, (0, 40), s0 + [eps, 0, 0], t_eval=T, rtol=1e-10, atol=1e-12).y
dist = np.linalg.norm(A - B, axis=0)
m = (T > 12) & (dist < 0.5); lam = np.polyfit(T[m], np.log(dist[m]), 1)[0]
# exponente de Lyapunov por renormalización (Benettin)
def lyap_lorenz(n=4000, dt=0.01, d0=1e-8):
    s = np.array([1., 1., 1.]); s = solve_ivp(lorenz, (0, 20), s, rtol=1e-9).y[:, -1]; p = s + [d0, 0, 0]; acc = 0
    for _ in range(n):
        s = solve_ivp(lorenz, (0, dt), s, rtol=1e-9).y[:, -1]; p = solve_ivp(lorenz, (0, dt), p, rtol=1e-9).y[:, -1]
        d = np.linalg.norm(p - s); acc += np.log(d/d0); p = s + (p - s) * d0/d
    return acc/(n*dt)
lam_b = lyap_lorenz()
horiz = np.log(1/eps)/lam_b
print(f"λ (pendiente de separación) ≈ {lam:.3f}; λ (Benettin) ≈ {lam_b:.3f} por unidad de tiempo; horizonte con error 1e-8 y tolerancia 1 ≈ {horiz:.1f}")
RES["lorenz"] = dict(lyap_pendiente=round(lam, 3), lyap_benettin=round(lam_b, 3), horizonte=round(horiz, 1))
fig = plt.figure(figsize=(15, 4.3))
ax = fig.add_subplot(1, 3, 1, projection="3d"); ax.plot(*A, lw=.4, color="#2F64B8"); ax.set_title("Atractor de Lorenz")
ax2 = fig.add_subplot(1, 3, 2); ax2.plot(T, A[0], lw=1, label="x₀"); ax2.plot(T, B[0], lw=1, ls="--", label="x₀ + 10⁻⁸"); ax2.set(xlabel="t", title="Dos trayectorias casi idénticas"); ax2.legend()
ax3 = fig.add_subplot(1, 3, 3); ax3.semilogy(T, dist, lw=1); ax3.semilogy(T[m], np.exp(np.polyval(np.polyfit(T[m], np.log(dist[m]), 1), T[m])), "r--", label=f"pendiente λ≈{lam:.2f}")
ax3.set(xlabel="t", ylabel="separación (log)", title="Crecimiento exponencial del error"); ax3.legend()
plt.tight_layout(); plt.savefig(FIG/"c1_lorenz.png", bbox_inches="tight"); plt.show()
""")
md("## C2. Mapa logístico: del orden al caos\n$x_{n+1} = r\\,x_n(1-x_n)$. Al aumentar r, el sistema pasa de un equilibrio a ciclos de 2, 4, 8… (duplicación de periodo) y luego a caos; el exponente de Lyapunov cambia de signo justo ahí.")
code(r"""
rs = np.linspace(2.5, 4.0, 1500); x = 0.5*np.ones_like(rs); lyap = np.zeros_like(rs); pts_r, pts_x = [], []
for i in range(1500):
    x = rs*x*(1-x)
    if i >= 500:
        lyap += np.log(np.abs(rs*(1-2*x)) + 1e-12)
        if i >= 1300: pts_r.append(rs.copy()); pts_x.append(x.copy())
lyap /= 1000
fig, ax = plt.subplots(2, 1, figsize=(11, 6), sharex=True)
ax[0].plot(np.concatenate(pts_r), np.concatenate(pts_x), ",k", alpha=.25); ax[0].set(ylabel="x", title="Diagrama de bifurcación")
ax[1].plot(rs, lyap, lw=.8); ax[1].axhline(0, color="r", lw=.8); ax[1].set(xlabel="r", ylabel="λ", title="Exponente de Lyapunov (λ > 0: caos)")
plt.tight_layout(); plt.savefig(FIG/"c2_logistico.png", bbox_inches="tight"); plt.show()
r_caos = rs[np.argmax(lyap > 0.01)]; print(f"Primer r con λ > 0 ≈ {r_caos:.3f} (teoría: 3,5699)"); RES["r_caos"] = round(float(r_caos), 3)
""")
md(r"""
## C3. ¿Hay "efecto mariposa" en la programación de cuadrillas?
Se toma una semana simulada y se alarga el servicio de **una sola OT** del lunes en 1, 5, 15, 30 o 60 minutos. La regla de despacho es determinista, así que cualquier diferencia posterior se debe a esa perturbación. Se repite con 10 OT distintas y se mide qué fracción de las asignaciones de la semana (qué cuadrilla atiende qué OT y qué día) cambia.
""")
code(r"""
def asignaciones(regla, delta, seed=42, dias=5, o=None):
    ots = estado_inicial(P, seed)["ots"]
    for d in range(dias): ots = anexar(ots, generar_llegadas(P, seed, d))
    if delta:
        i = ots["idx"][o]; t = P["pool"]["target"][i]; sdv = P["pool"]["sd_serv"][i]
        ts0 = t * np.exp(P["pool"]["mu_serv"][i] + sdv * ots["z_serv"][o, 0])
        ots["z_serv"][o, 0] += np.log((ts0 + delta) / ts0) / sdv          # exactamente +delta minutos
    _, log = simular(ots, P, regla, 0, dias, seed, CFG_OPT if regla == "OPTIMIZADA" else None, registrar=True)
    return pd.DataFrame(log, columns=["dia", "cuadrilla", "ot", "t", "td", "ts", "fallo", "inc"])
mar = []
for r in ["FIFO", "VENCIMIENTO", "MENOR_DURACION", "OPTIMIZADA"]:
    a0 = asignaciones(r, 0); x0 = set(map(tuple, a0[["dia", "cuadrilla", "ot"]].values))
    victimas = a0[a0.dia == 0].sort_values("t").ot.values[5:65:6]
    for delta in [1, 5, 15, 30, 60]:
        ch = []
        for o in victimas:
            a1 = asignaciones(r, delta, o=int(o)); x1 = set(map(tuple, a1[["dia", "cuadrilla", "ot"]].values))
            ch.append(1 - len(x0 & x1) / len(x0 | x1))
        mar.append(dict(regla=r, minutos=delta, fraccion_cambiada=np.mean(ch), prob_algun_cambio=np.mean(np.array(ch) > 0)))
mar = pd.DataFrame(mar); display(mar.pivot(index="minutos", columns="regla", values="fraccion_cambiada").round(4))
RES["mariposa"] = mar.round(4).to_dict("records")
fig, ax = plt.subplots(figsize=(7, 3.8))
for r, g in mar.groupby("regla"): ax.plot(g.minutos, 100 * g.fraccion_cambiada, marker="o", label=r)
ax.set(xlabel="minutos agregados a una OT", ylabel="% de asignaciones que cambian", title="Sensibilidad de la programación a una perturbación"); ax.legend()
plt.tight_layout(); plt.savefig(FIG/"c3_mariposa.png", bbox_inches="tight"); plt.show()
""")
md(r"""
**Lectura.** A diferencia de Lorenz, la programación **no amplifica** las perturbaciones pequeñas: un retraso de pocos minutos casi nunca cambia una asignación, porque las reglas deciden con tiempos *estimados* y solo un cambio que cruza un umbral (otra cuadrilla queda libre primero, o una OT deja de caber en la jornada) altera la cascada; incluso una hora de retraso cambia menos del 3 % de las asignaciones de la semana. El sistema es **estocástico pero no caótico**: su incertidumbre viene de la variabilidad de tiempos y llegadas, no de una sensibilidad exponencial. Consecuencia práctica para el gemelo: un plan de pocos días es estable, y re-sincronizar a diario basta; en un sistema caótico como el clima (Lorenz), en cambio, el horizonte de predicción está limitado por λ y la única defensa es asimilar datos con frecuencia y pronosticar con conjuntos de escenarios.
""")
code(r"""
Path("resultados_taller_final.json").write_text(json.dumps(RES, indent=1, default=str, ensure_ascii=False), encoding="utf-8")
print("Resultados trazables en resultados_taller_final.json")
""")
md(r"""
# Bibliografía
- Grieves, M., & Vickers, J. (2017). Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems. En *Transdisciplinary Perspectives on Complex Systems* (pp. 85–113). Springer.
- Digital Twin Consortium. (2020). *Definition of a digital twin*.
- Law, A. M. (2015). *Simulation Modeling and Analysis* (5.ª ed.). McGraw-Hill.
- Pinedo, M. L. (2016). *Scheduling: Theory, Algorithms, and Systems* (5.ª ed.). Springer.
- Lorenz, E. N. (1963). Deterministic nonperiodic flow. *Journal of the Atmospheric Sciences*, 20(2), 130–141.
- Strogatz, S. H. (2015). *Nonlinear Dynamics and Chaos* (2.ª ed.). Westview Press.
- Benettin, G., Galgani, L., Giorgilli, A., & Strelcyn, J.-M. (1980). Lyapunov characteristic exponents for smooth dynamical systems. *Meccanica*, 15, 9–20.
- Mamdani, E. H., & Assilian, S. (1975). An experiment in linguistic synthesis with a fuzzy logic controller. *Int. J. Man-Machine Studies*, 7(1), 1–13.
""")
nb["cells"] = C
nb["metadata"]["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
nbf.write(nb, "TallerFinal_Gemelo_Cuadrillas_Caos.ipynb")
print("ok", len(C))
