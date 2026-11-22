import nbformat as nbf
from pathlib import Path

nb = nbf.v4.new_notebook(); C = []
md = lambda s: C.append(nbf.v4.new_markdown_cell(s.strip("\n")))
code = lambda s: C.append(nbf.v4.new_code_cell(s.strip("\n")))
src = lambda f: Path(f).read_text(encoding="utf-8")

md(r"""
# Taller Final · Parte B — Gemelo digital de calidad del aire y clima
## Valle de Aburrá, 2017 (red SIATA)

**Tema libre del equipo.** Segundo gemelo digital, sobre un sistema distinto al de las cuadrillas: la concentración horaria de material particulado fino (PM2.5) en las estaciones del Valle de Aburrá y las variables meteorológicas que la acompañan (temperatura, humedad, lluvia, viento y radiación).

**Pregunta que responde el gemelo.** A las 6 p. m. de cada día: *¿cuál es la probabilidad de que mañana el promedio de 24 h de PM2.5 supere 37 µg/m³ (límite diario de la Resolución 2254 de 2017) en cada estación, y conviene emitir una alerta?* Y como experimento: *¿cuántos días de excedencia se evitarían con una medida de contingencia sobre el tráfico?*

**Datos.** 142 archivos CSV horarios de 2017 (repositorio `mafe97/eda_analysis_dataset_kaggle`, curso ET0203), más `Ubicacion_Estaciones_PM2.5.xls`. Entrenamiento: enero–agosto; prueba: septiembre–diciembre (no se usa para ajustar). Semilla base: 2017.
""")
code(r"""
import sys, os, json, warnings, time
from pathlib import Path
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from scipy import stats
warnings.filterwarnings("ignore")
for cand in ["Dataset", "../eda_analysis_dataset_kaggle/Dataset", "/home/claude/eda_analysis_dataset_kaggle/Dataset"]:
    if Path(cand).exists(): DATA_AIRE = cand; break
FIG = Path("figs_clima"); FIG.mkdir(exist_ok=True)
plt.rcParams.update({"figure.dpi": 110, "axes.grid": True, "grid.alpha": .3, "axes.spines.top": False, "axes.spines.right": False})
RES = {}
""")
md("## Código\n`load_aire.py` (lectura y validación) y `clima_core.py` (modelo del gemelo) se incluyen completos.")
code("# ===== load_aire.py =====\n" + src("load_aire.py"))
code("# ===== clima_core.py =====\n" + src("clima_core.py"))

md("# B1. Validación del dataset")
code(r"""
d, nfiles = leer_crudo(DATA_AIRE)
ubic = pd.read_excel(f"{DATA_AIRE}/Ubicacion_Estaciones_PM2.5.xls")
print(f"Archivos CSV: {nfiles} | filas estación-hora: {len(d):,} | estaciones con datos: {d.codigoSerial.nunique()} | estaciones en el catálogo: {len(ubic)}")
print("Duplicados (fecha-hora, estación):", d.duplicated(['Fecha_Hora', 'codigoSerial']).sum())
grid_ok = d.groupby('codigoSerial').apply(lambda g: (g.Fecha_Hora.diff().dropna() == pd.Timedelta(hours=1)).all())
print("Malla horaria continua en todas las estaciones:", bool(grid_ok.all()))
print("Estaciones del catálogo sin archivos:", sorted(set(ubic.Codigo) - set(d.codigoSerial)))
c, aud = validar(d)
display(aud)
aud.to_csv("validacion_dataset_aire.csv", index=False); RES["auditoria"] = aud.to_dict("records")
cob = c.assign(mes=c.Fecha_Hora.dt.month).groupby(["codigoSerial", "mes"]).pm25.apply(lambda x: x.notna().mean()).unstack().reindex(columns=range(1, 13))
fig, ax = plt.subplots(1, 2, figsize=(15, 5), gridspec_kw={"width_ratios": [1.4, 1]})
im = ax[0].imshow(cob.fillna(0).values, aspect="auto", cmap="Blues", vmin=0, vmax=1)
ax[0].set_yticks(range(len(cob))); ax[0].set_yticklabels(cob.index); ax[0].set_xticks(range(12)); ax[0].set_xticklabels(["E","F","M","A","M","J","J","A","S","O","N","D"])
ax[0].set_title("Cobertura de PM2.5 válido por estación y mes"); plt.colorbar(im, ax=ax[0], fraction=.03)
met_ok = c.groupby("codigoSerial")[["taire10_ssr", "pliquida_ssr", "vviento_ssr"]].apply(lambda g: g.notna().mean().min() > .5)
u = ubic.set_index("Codigo")
for cod, row in u.iterrows():
    tiene = cod in c.codigoSerial.unique(); m = tiene and met_ok.get(cod, False)
    ax[1].scatter(row.Longitud, row.Latitud, s=80 if m else 40, c="#C8641A" if m else ("#2F64B8" if tiene else "#B9C2C9"), edgecolor="k")
    ax[1].annotate(str(cod), (row.Longitud, row.Latitud), fontsize=7, xytext=(4, 2), textcoords="offset points")
ax[1].set(title="Estaciones (naranja: PM2.5 + meteorología todo el año)", xlabel="longitud", ylabel="latitud")
plt.tight_layout(); plt.savefig(FIG/"b1_validacion.png", bbox_inches="tight"); plt.show()
""")
md(r"""
**Resultado de la validación**
- 142 archivos, 20 estaciones con datos y 103.872 registros estación-hora; sin duplicados y con malla horaria continua (cada archivo cubre su mes completo). La estación 90 (Sabaneta) aparece en el catálogo de ubicaciones pero no tiene archivos.
- Los ausentes vienen codificados como **−9999** (y −9990/−9993 en meteorología). Además, cada variable trae una **bandera de calidad**: 1 es dato válido y 151 es dato inválido. Ambos se convierten en faltantes en la copia de análisis; los CSV originales no se modifican.
- **PM2.5** queda con 88,6 % de datos válidos. **PM1 y PST** están vacíos en todo el año y se descartan. La **presión** tiene muchos datos marcados inválidos (49 % válidos), así que no se usa.
- Solo 8 estaciones (3, 12, 25, 28, 31, 38, 44 y 48) tienen PM2.5 y meteorología durante todo el año; las de las series 69–88 se incorporaron entre julio y octubre. El gemelo trabaja con esas 8; la estación 25 (Universidad Nacional, El Volador) se usa para los ejemplos detallados.
""")

md("# B2. Cómo se modeló cada variable")
code(r"""
tabla = pd.DataFrame([
 ["PM2.5 horario", "Estado observado", "log(PM2.5 + 1) para estabilizar la varianza (asimetría fuerte)", "Sensor de la estación; válido si bandera = 1"],
 ["Ciclo diario c(hora, tipo de día)", "Parámetro", "Media de log(PM2.5+1) por hora para laboral, sábado y domingo/festivo", "Entrenamiento ene–ago"],
 ["Anomalía a_t", "Estado del gemelo", "AR con memoria horaria (a_{t-1}, a_{t-2}) y de varios días (media de las últimas 24 h)", "Mínimos cuadrados en entrenamiento"],
 ["Choque ε_t", "Aleatoria", "Remuestreo (bootstrap) de los residuos de entrenamiento; no se impone normalidad", "Residuos del AR"],
 ["Lluvia, viento, radiación, humedad, temperatura", "Explicativas", "Regresión de la anomalía sobre meteorología estandarizada (modelo explicativo)", "Sensores meteorológicos"],
 ["Meteorología futura", "Supuesto", "No se usa en el pronóstico: con valores típicos por hora no mejora; el gemelo no conoce el clima de mañana", "Comparación B3"],
 ["Festivos", "Parámetro", "Calendario colombiano 2017 (domingo/festivo comparten ciclo)", "Calendario oficial"],
 ["Umbral de decisión", "Parámetro", "Promedio 24 h > 37 µg/m³", "Resolución 2254 de 2017"],
 ["Contingencia vehicular", "Decisión (escenario)", "Reduce en r la parte de PM2.5 sobre el fondo (P5) de 6:00 a 20:00 en días laborales", "Supuesto ilustrativo"],
], columns=["Variable", "Tipo", "Cómo se modeló", "Fuente"])
tabla.to_csv("tabla_variables_clima.csv", index=False); tabla
""")

md("# B3. El modelo: ciclo diario, meteorología y memoria")
code(r"""
s = serie_estacion(c, 25)
Mx = ModeloAire().ajustar(s, con_met=True); M = ModeloAire().ajustar(s, con_met=False)
fig, ax = plt.subplots(1, 3, figsize=(16, 4))
for t, nom in zip([0, 1, 2], ["laboral", "sábado", "domingo/festivo"]):
    ax[0].plot(range(24), np.expm1(M.ciclo.loc[t].values), marker="o", ms=3, label=nom)
ax[0].set(xlabel="hora", ylabel="µg/m³ (típico)", title="Ciclo diario de PM2.5 · estación 25"); ax[0].legend()
ax[1].barh(MET, Mx.beta, color=["#2F64B8" if b < 0 else "#C8641A" for b in Mx.beta]); ax[1].axvline(0, color="k", lw=.8)
ax[1].set(title=f"Efecto de la meteorología (modelo explicativo, R² = {Mx.r2_met:.2f})", xlabel="cambio en log(PM2.5) por 1 desv. estándar")
dm = s.pm25.resample("D").mean(); ax[2].plot(dm.index, dm, lw=1); ax[2].axhline(LIMITE_24H, color="#B23A2E", ls="--", label="37 µg/m³"); ax[2].axvline(CORTE, color="k", ls=":", label="inicio prueba")
ax[2].set(title="Promedio diario 2017 · estación 25"); ax[2].legend()
plt.tight_layout(); plt.savefig(FIG/"b3_modelo.png", bbox_inches="tight"); plt.show()
print("Coeficientes de memoria φ (a_{t-1}, a_{t-2}, media 24 h):", M.phi.round(3), "| σ residuo:", round(M.sigma, 3))
RES["beta_met"] = dict(zip(MET, Mx.beta.round(4))); RES["phi"] = M.phi.round(4).tolist()
""")
code(r"""
# Comparación de modelos de pronóstico por horizonte (prueba, estación 25)
def pron_det(Mod, t0, h, met_obs=False):
    buf = Mod.estado(s, t0); idx, e = Mod.pronosticar(s, t0, h, buf, n=200, rng=np.random.default_rng(int(t0.value % 2**31)), met_obs=met_obs)
    return np.median(e, axis=0)
class AR2(ModeloAire):
    @staticmethod
    def _diseno(a): return pd.DataFrame({"a1": a.shift(1), "a2": a.shift(2), "m24": 0 * a})
M_ar2 = AR2().ajustar(s); M_ar2.phi[2] = 0
HZ = [1, 3, 6, 12, 24, 36]; err = {k: {h: [] for h in HZ} for k in ["Persistencia", "Climatología (ciclo)", "AR horario", "AR + memoria 24 h", "AR + memoria + meteo típica"]}
for t0 in s[s.index >= CORTE].index[::11][:-40]:
    if np.isnan(s.pm25.get(t0, np.nan)): continue
    obs = s.pm25.loc[t0 + H: t0 + 36 * H].values
    fut = s.loc[t0 + H: t0 + 36 * H]
    f = {"Persistencia": np.full(36, s.pm25[t0]), "Climatología (ciclo)": np.expm1(M._c(fut).values),
         "AR horario": pron_det(M_ar2, t0, 36), "AR + memoria 24 h": pron_det(M, t0, 36), "AR + memoria + meteo típica": pron_det(Mx, t0, 36)}
    for k, v in f.items():
        for h in HZ:
            if not np.isnan(obs[h-1]): err[k][h].append(v[h-1] - obs[h-1])
rmse = pd.DataFrame({k: {h: np.sqrt(np.mean(np.square(v[h]))) for h in HZ} for k, v in err.items()}); rmse.index.name = "horizonte (h)"
display(rmse.round(2)); RES["rmse_horizonte"] = rmse.round(3).reset_index().to_dict("records")
rmse.plot(marker="o", figsize=(8, 4), title="Error de pronóstico (RMSE, µg/m³) en prueba · estación 25"); plt.ylabel("RMSE"); plt.tight_layout(); plt.savefig(FIG/"b3_rmse.png", bbox_inches="tight"); plt.show()
""")
md("**Selección.** El modelo *AR + memoria de 24 h* es el mejor entre 1 y 6 horas y supera a la persistencia en todos los horizontes; desde las 12 horas todos los modelos convergen al ciclo típico, que es el límite de lo que se puede predecir sin meteorología futura. Añadir la meteorología con valores típicos por hora empeora un poco el pronóstico, porque el gemelo no conoce el clima del día siguiente; por eso la meteorología se usa para **explicar** (el viento y la lluvia bajan el PM2.5; la humedad y la temperatura altas lo acompañan al alza) y no para pronosticar. Si el gemelo se conectara a un pronóstico meteorológico real, ese término se podría activar.")
code(r"""
# Residuos: ¿normal o bootstrap?
r = M.resid
ks_n = stats.kstest((r - r.mean())/r.std(), "norm").statistic; kurt = stats.kurtosis(r)
print(f"Residuos del AR: KS vs normal = {ks_n:.3f}; curtosis en exceso = {kurt:.2f} (colas más pesadas que la normal) → se remuestrean los residuos en lugar de suponer normalidad")
RES["residuos"] = dict(ks_normal=round(ks_n, 4), curtosis=round(float(kurt), 2))
fig, ax = plt.subplots(1, 2, figsize=(11, 3.6))
ax[0].hist(np.log1p(s.pm25.dropna()), bins=60, color="#7C93A8"); ax[0].set_title("log(PM2.5+1): casi simétrico")
stats.probplot(r, dist="norm", plot=ax[1]); ax[1].set_title("QQ de residuos vs normal")
plt.tight_layout(); plt.savefig(FIG/"b3_residuos.png", bbox_inches="tight"); plt.show()
""")

md(r"""
# B4. El gemelo en operación: sincronizar, pronosticar, perder la señal
El gemelo recibe cada hora la medición de la estación (sincroniza su estado) y mantiene un **conjunto de 300 futuros posibles** para las próximas 36 horas. Se simula además una **caída de la conexión**: desde el 20 de octubre a las 6:00 el gemelo deja de recibir datos durante 48 horas y sigue pronosticando con su última copia.
""")
code(r"""
t_ini, t_fin, t_caida = pd.Timestamp("2017-10-16"), pd.Timestamp("2017-10-24"), pd.Timestamp("2017-10-20 06:00")
fig, ax = plt.subplots(figsize=(15, 4.5))
obs = s.pm25.loc[t_ini:t_fin]; ax.plot(obs.index, obs, color="k", lw=1, label="observado")
p50, p05, p95, tt = [], [], [], []
for t0 in pd.date_range(t_ini, t_fin - H, freq="h"):
    ultimo = min(t0, t_caida) if t_caida <= t0 < t_caida + 48 * H else t0
    k = int((t0 - ultimo) / H) + 1
    buf = M.estado(s, ultimo); idx, e = M.pronosticar(s, ultimo, k, buf, n=300, rng=np.random.default_rng(k + t0.dayofyear * 100))
    v = e[:, -1]; tt.append(idx[-1]); p50.append(np.median(v)); p05.append(np.percentile(v, 5)); p95.append(np.percentile(v, 95))
ax.fill_between(tt, p05, p95, color="#C8641A", alpha=.25, label="gemelo P5–P95"); ax.plot(tt, p50, color="#C8641A", lw=1.5, label="gemelo mediana")
ax.axvspan(t_caida, t_caida + 48 * H, color="#B23A2E", alpha=.08, label="sin conexión (48 h)"); ax.axhline(LIMITE_24H, color="#B23A2E", ls=":", lw=1)
ax.set(title="Gemelo de la estación 25: pronóstico a 1 h con sincronización horaria y durante una caída de 48 h", ylabel="PM2.5 (µg/m³)"); ax.legend(ncol=5, fontsize=8)
plt.tight_layout(); plt.savefig(FIG/"b4_operacion.png", bbox_inches="tight"); plt.show()
""")
code(r"""
# ¿Cuánto vale sincronizar? error según horas desde la última sincronización
K = [1, 2, 3, 6, 12, 24, 48, 72]; e_k = {k: [] for k in K}; ancho = {k: [] for k in K}
for t in s[s.index >= CORTE].index[100::13]:
    if np.isnan(s.pm25.get(t, np.nan)): continue
    for k in K:
        t0 = t - k * H; buf = M.estado(s, t0); idx, e = M.pronosticar(s, t0, k, buf, n=200, rng=np.random.default_rng(k))
        e_k[k].append(np.median(e[:, -1]) - s.pm25[t]); ancho[k].append(np.percentile(e[:, -1], 95) - np.percentile(e[:, -1], 5))
clim_err = np.sqrt(np.nanmean((np.expm1(M._c(s[s.index >= CORTE])) - s.pm25[s.index >= CORTE]) ** 2))
sync = pd.DataFrame({"RMSE": {k: np.sqrt(np.mean(np.square(v))) for k, v in e_k.items()}, "ancho_P5_P95": {k: np.mean(v) for k, v in ancho.items()}})
sync.index.name = "horas sin sincronizar"; sync["% del error climatológico"] = 100 * sync.RMSE / clim_err
display(sync.round(2)); RES["sincronizacion"] = sync.round(3).reset_index().to_dict("records"); RES["rmse_climatologia"] = round(float(clim_err), 3)
h_pred = next((k for k in K if sync.RMSE[k] > 0.95 * clim_err), None); RES["horizonte_predictibilidad_h"] = h_pred
fig, ax = plt.subplots(figsize=(7, 3.8)); ax.plot(sync.index, sync.RMSE, marker="o", label="gemelo"); ax.axhline(clim_err, color="grey", ls="--", label="sin gemelo (ciclo típico)")
ax.set_xscale("log"); ax.set(xlabel="horas desde la última sincronización", ylabel="RMSE (µg/m³)", title="El valor de mantener el gemelo conectado"); ax.legend()
plt.tight_layout(); plt.savefig(FIG/"b4_sincronizacion.png", bbox_inches="tight"); plt.show()
print(f"Horizonte práctico de predictibilidad ≈ {h_pred} h (el error alcanza el 95 % del error climatológico)")
""")
md("**Lectura.** Con sincronización horaria el error a 1 h es cerca del 72 % del que daría el ciclo típico, y la banda de 90 % de los escenarios mide unos 20 µg/m³. A medida que pasan horas sin datos el error crece y la banda se ensancha: hacia las 12 horas el gemelo ya no sabe más que el ciclo típico (95 % del error climatológico), y desde las 24 horas lo iguala. Ese es su **horizonte práctico de predictibilidad**. Es el mismo fenómeno que la teoría del caos describe para la atmósfera (Parte C del notebook del Gemelo 1): la predicción se degrada con el tiempo y la única defensa es **asimilar datos con frecuencia** y pronosticar con **conjuntos de escenarios**. Aquí el error se satura en lugar de crecer sin límite porque el modelo es estadístico y estable; en un modelo físico de la atmósfera el crecimiento inicial es exponencial.")

md(r"""
# B5. La decisión: alerta para el día siguiente en 8 estaciones
Cada día a las 6 p. m. el gemelo de cada estación pronostica el promedio de 24 h de mañana con 300 escenarios y calcula P(promedio > 37 µg/m³). Se emite alerta si esa probabilidad supera un umbral p*. El umbral se elige en **entrenamiento** minimizando un costo ilustrativo (falsa alarma = 1, excedencia no avisada = 5) y se evalúa en **prueba**. Línea base: *persistencia* (alertar si el promedio de las últimas 24 h ya superó 37).
""")
code(r"""
EST = [3, 12, 25, 28, 31, 38, 44, 48]; filas = []; modelos = {}; series = {}; t0r = time.time()
for e in EST:
    se = serie_estacion(c, e); Me = ModeloAire().ajustar(se); modelos[e], series[e] = Me, se
    dm_e = se.pm25.resample("D").agg(["mean", "count"])
    for dia in pd.date_range("2017-01-05", "2017-12-31"):
        t0 = dia - 6 * H
        idx, ens = Me.pronosticar(se, t0, 30, Me.estado(se, t0), n=300, rng=np.random.default_rng([e, dia.dayofyear]))
        m24 = ens[:, 6:30].mean(axis=1)
        filas.append(dict(estacion=e, dia=dia, p=(m24 > LIMITE_24H).mean(), mediana=np.median(m24), obs=dm_e.loc[dia, "mean"] if dm_e.loc[dia, "count"] >= 18 else np.nan,
                          persist=se.pm25.loc[t0 - 23 * H: t0].mean(), ens=ens.astype(np.float32) if dia >= CORTE else None, idx=idx))
al = pd.DataFrame(filas).dropna(subset=["obs", "persist"]); al["evento"] = al.obs > LIMITE_24H; al["prueba"] = al.dia >= CORTE
print(f"{len(al)} pronósticos estación-día en {time.time()-t0r:.0f} s; eventos: entrenamiento {al[~al.prueba].evento.sum()}, prueba {al[al.prueba].evento.sum()}")
def evaluar(alerta, ev):
    h = int((alerta & ev).sum()); fa = int((alerta & ~ev).sum()); mi = int((~alerta & ev).sum())
    return dict(aciertos=h, falsas_alarmas=fa, no_avisadas=mi, POD=h/max(h+mi, 1), FAR=fa/max(h+fa, 1), CSI=h/max(h+mi+fa, 1), costo=fa + 5*mi)
grid = pd.DataFrame([dict(p_umbral=p, **evaluar(al[~al.prueba].p >= p, al[~al.prueba].evento)) for p in np.round(np.arange(.05, .8, .05), 2)])
p_star = float(grid.loc[grid.costo.idxmin(), "p_umbral"]); print("Umbral elegido en entrenamiento: p* =", p_star)
te = al[al.prueba]
comp = pd.DataFrame({"Gemelo (p ≥ p*)": evaluar(te.p >= p_star, te.evento), "Persistencia (ayer > 37)": evaluar(te.persist > LIMITE_24H, te.evento),
                     "Nunca alertar": evaluar(te.p > 2, te.evento), "Siempre alertar": evaluar(te.p >= 0, te.evento)}).T
from sklearn.metrics import roc_auc_score
comp["AUC"] = [roc_auc_score(te.evento, te.p), roc_auc_score(te.evento, te.persist), np.nan, np.nan]
comp["Brier"] = [((te.p - te.evento) ** 2).mean(), np.nan, np.nan, ((te.evento.mean() - te.evento) ** 2).mean()]
display(comp.round(3)); RES["alertas"] = comp.round(4).reset_index().to_dict("records"); RES["p_star"] = p_star
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
ax[0].plot(grid.p_umbral, grid.POD, marker="o", label="detección (POD)"); ax[0].plot(grid.p_umbral, grid.FAR, marker="s", label="falsas alarmas (FAR)")
ax[0].axvline(p_star, color="k", ls=":"); ax[0].set(xlabel="umbral de probabilidad p*", title="Elección del umbral (entrenamiento)"); ax[0].legend()
bins = np.linspace(0, 1, 11); te_b = te.assign(b=pd.cut(te.p, bins, include_lowest=True)).groupby("b", observed=True).agg(p=("p", "mean"), f=("evento", "mean"), n=("p", "size"))
ax[1].plot([0, 1], [0, 1], "k--", lw=.8); ax[1].plot(te_b.p, te_b.f, marker="o"); ax[1].set(xlabel="probabilidad pronosticada", ylabel="frecuencia observada", title="Confiabilidad (prueba)")
plt.tight_layout(); plt.savefig(FIG/"b5_alertas.png", bbox_inches="tight"); plt.show()
""")
md("**Lectura.** El gemelo separa muy bien los días con y sin excedencia (AUC = 0,94 frente a 0,90 de la persistencia) y su puntaje de Brier es la mitad del de la climatología, es decir, sus probabilidades son útiles. Con el umbral elegido (p* = 0,20) detecta el 84 % de los episodios frente al 67 % de la persistencia, a cambio de más falsas alarmas: es la decisión correcta si dejar pasar un episodio cuesta cinco veces más que una alarma innecesaria, y el costo total baja de 257 a 226. Si la autoridad valorara más evitar falsas alarmas, basta con subir p*. Los episodios del valle se concentran en marzo y entre octubre y noviembre, cuando la atmósfera es más estable.")

md("# B6. Experimento: ¿qué evitaría una contingencia vehicular?")
code(r"""
RS = [0.0, 0.1, 0.2, 0.3]; exp = []
for r_ in RS:
    tot_dias, tot_alert = 0.0, 0
    for _, row in te.iterrows():
        Me = modelos[row.estacion]
        ens = contingencia(row.ens, row.idx, Me.fondo, r_) if r_ > 0 else row.ens
        m24 = ens[:, 6:30].mean(axis=1); pr = (m24 > LIMITE_24H).mean()
        tot_dias += pr; tot_alert += int(pr >= p_star)
    exp.append(dict(reduccion=f"{int(r_*100)} %", dias_excedencia_esperados=tot_dias, alertas=tot_alert))
exp = pd.DataFrame(exp); exp["vs_sin_medida_%"] = 100 * (exp.dias_excedencia_esperados / exp.dias_excedencia_esperados.iloc[0] - 1)
display(exp.round(1)); RES["contingencia"] = exp.round(3).to_dict("records")
plt.figure(figsize=(6, 3.6)); plt.bar(exp.reduccion, exp.dias_excedencia_esperados, color=["#7C93A8", "#E0A06B", "#C8641A", "#8E3F0E"])
plt.ylabel("días estación con excedencia (esperados)"); plt.title("Sep–dic, 8 estaciones: efecto de reducir emisiones de tráfico"); plt.tight_layout(); plt.savefig(FIG/"b6_contingencia.png", bbox_inches="tight"); plt.show()
""")
md("**Cuidado con la interpretación.** La reducción se aplica a la parte de PM2.5 por encima del fondo, solo en horas de tráfico de días laborales; es un supuesto ilustrativo, no un modelo de emisiones. Sirve para comparar órdenes de magnitud y para mostrar cómo el gemelo permite experimentar *antes* de decretar una medida, que es su función.")
from nb_extra_clima import extras
extras(md, code)
code(r"""
Path("resultados_gemelo_clima.json").write_text(json.dumps(RES, indent=1, default=str, ensure_ascii=False), encoding="utf-8")
print("Resultados en resultados_gemelo_clima.json")
""")
md(r"""
# Limitaciones
- Datos de 2017 de una sola red; el gemelo se valida con septiembre–diciembre del mismo año, no con otro año.
- El pronóstico no usa meteorología futura; con un pronóstico meteorológico real mejoraría en episodios de lluvia o viento.
- Cada estación es un gemelo independiente; no se modela el transporte de contaminantes entre estaciones.
- El escenario de contingencia es ilustrativo; un estudio real necesitaría un inventario de emisiones.

# Bibliografía
- Área Metropolitana del Valle de Aburrá & SIATA. Red de monitoreo de calidad del aire.
- Ministerio de Ambiente y Desarrollo Sostenible. (2017). *Resolución 2254 de 2017*.
- Box, G. E. P., Jenkins, G. M., Reinsel, G. C., & Ljung, G. M. (2015). *Time Series Analysis: Forecasting and Control* (5.ª ed.). Wiley.
- Kalnay, E. (2003). *Atmospheric Modeling, Data Assimilation and Predictability*. Cambridge University Press.
- Wilks, D. S. (2019). *Statistical Methods in the Atmospheric Sciences* (4.ª ed.). Elsevier.
- Lorenz, E. N. (1963). Deterministic nonperiodic flow. *J. Atmos. Sci.*, 20, 130–141.
""")
nb["cells"] = C
nb["metadata"]["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
nbf.write(nb, "TallerFinal_Gemelo2_Clima_Aire.ipynb"); print("ok", len(C))
