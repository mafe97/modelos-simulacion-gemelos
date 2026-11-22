"""Sección A8 del notebook del Gemelo 1: optimización con Google OR-Tools (CP-SAT)."""
def extras(md, code):
    md(r"""
# A8. Optimización con Google OR-Tools (CP-SAT)
La regla «OPTIMIZADA» (A3) decide **una OT a la vez** con un índice y un voraz. El profesor sugirió usar **Google OR-Tools**; aquí se reemplaza esa decisión local por un modelo de optimización que reparte **todo el trabajo del día** entre las cuadrillas a la vez. Cada mañana y por especialidad, el gemelo resuelve con CP-SAT un problema de asignación con capacidad (varias mochilas, una por cuadrilla):

$$\max \sum_{o,k} \big(v_o - \gamma\, d_{o,k}\big)\,x_{o,k}\qquad \text{s.a.}\quad \sum_k x_{o,k}\le 1\ \ \forall o,\qquad \sum_o (d_{o,k}+s_o)\,x_{o,k}\le C\ \ \forall k,\qquad x_{o,k}\in\{0,1\}$$

- $x_{o,k}=1$ si la OT $o$ se asigna a la cuadrilla $k$; $d_{o,k}$ es el traslado estimado, $s_o$ el servicio estimado y $C$ la jornada (540 min).
- $v_o$ es el **valor de salvar la OT**: crece cuanto más cerca está de vencer (días restantes ≤ θ); una OT ya vencida vale poco (ya incumplió el ANS) y se atiende después.
- $\gamma$ pondera el traslado (en el código, `w_desp × 0,5`): entre planes que salvan las mismas OT, el solver prefiere el de menos desplazamiento.
- Se permite el apoyo entre subzonas (la cuadrilla puede atender OT de otra subzona, con su traslado mayor).

El plan resuelto fija **qué OT va primero a cada cuadrilla**; después el simulador sigue con el mismo despacho voraz de la regla optimizada y con las mismas fallas aleatorias (visitas fallidas, incidentes), de modo que la comparación es justa. El solver se configura de forma **determinista** (`num_workers=1`, `max_deterministic_time=0,25`, semilla fija) para que cada semana de prueba dé siempre el mismo resultado.
""")
    code(r"""
# Evaluación de la regla ORTOOLS con las mismas semanas de prueba (números aleatorios comunes)
from multiprocessing import Pool
CFG_ORT = {"theta": 2, "w_desp": 4.0, "ayuda": True}
def _una(args):
    regla, seed, wd = args
    cfg = CFG_OPT if regla == "OPTIMIZADA" else {"theta": 2, "w_desp": wd, "ayuda": True}
    r = correr_ventana(P, "ORTOOLS" if regla.startswith("ORTOOLS") else regla, seed, cfg=cfg); r.update(regla=regla, rep=seed); return r
N_ORT = 120
if Path("resultados/ortools_semanas.csv").exists():            # resultados guardados de una corrida anterior (misma semilla → mismo resultado)
    ort = pd.read_csv("resultados/ortools_semanas.csv"); print("Cargado ortools_semanas.csv:", len(ort), "corridas")
else:
    t0 = time.time()
    jobs = [(r, 200000 + i, 4.0) for i in range(N_ORT) for r in ("FIFO", "OPTIMIZADA", "ORTOOLS")]
    jobs += [("ORTOOLS_w1", 200000 + i, 1.0) for i in range(N_ORT // 2)] + [("ORTOOLS_w2", 200000 + i, 2.0) for i in range(N_ORT // 2)]
    with Pool(os.cpu_count() or 1) as pool: ort = pd.DataFrame(pool.map(_una, jobs, chunksize=2))
    ort.to_csv("resultados/ortools_semanas.csv", index=False); print(f"{len(jobs)} corridas en {time.time()-t0:.0f} s")
ORDEN = ["FIFO", "OPTIMIZADA", "ORTOOLS"]
tab_o = ort[ort.regla.isin(ORDEN)].groupby("regla").agg(incumpl=("incumpl", "mean"), completadas=("completadas", "mean"), abiertas_vencidas=("abiertas_vencidas", "mean"),
        min_desplaz=("min_desplaz", "mean"), costo_por_ot=("costo_por_ot", "mean"), utilizacion=("utilizacion", "mean")).reindex(ORDEN)
display(tab_o.round(3))
w = ort[ort.regla.isin(ORDEN)].pivot(index="rep", columns="regla", values="incumpl")
def comp(a, b):
    x = (w[a] - w[b]).dropna(); h = 1.96 * x.std() / np.sqrt(len(x)); return dict(comparacion=f"{a} − {b}", diff_media=x.mean(), IC95_inf=x.mean() - h, IC95_sup=x.mean() + h, pct_semanas_mejor=100 * (x < 0).mean())
dif_o = pd.DataFrame([comp("ORTOOLS", "FIFO"), comp("ORTOOLS", "OPTIMIZADA"), comp("OPTIMIZADA", "FIFO")]).set_index("comparacion"); display(dif_o.round(4))
RES["ortools_tabla"] = tab_o.round(4).reset_index().to_dict("records"); RES["ortools_diferencias"] = dif_o.round(4).reset_index().to_dict("records")
""")
    code(r"""
# Compromiso entre cumplir el ANS y desplazarse: peso del traslado (w_desp) en el modelo
fr = ort.groupby("regla").agg(n=("rep", "size"), incumpl=("incumpl", "mean"), min_desplaz=("min_desplaz", "mean"), costo_por_ot=("costo_por_ot", "mean"))
fr = fr.loc[["FIFO", "OPTIMIZADA", "ORTOOLS", "ORTOOLS_w2", "ORTOOLS_w1"]]; fr["w_desp"] = [np.nan, 4.0, 4.0, 2.0, 1.0]
display(fr.round(3)); RES["ortools_frontera"] = fr.round(4).reset_index().to_dict("records")
fig, ax = plt.subplots(1, 3, figsize=(16, 4.2))
cl = {"FIFO": "#7C93A8", "OPTIMIZADA": "#2F64B8", "ORTOOLS": "#C8641A"}
ax[0].boxplot([ort[ort.regla == r].incumpl for r in ORDEN], showfliers=False, patch_artist=True, boxprops=dict(facecolor="#E6EBE7")); ax[0].set_xticklabels(ORDEN); ax[0].set_ylabel("incumplimiento ANS"); ax[0].set_title("Incumplimiento por semana (120 semanas)")
for r in ORDEN: ax[1].hist(ort[ort.regla == r].incumpl, bins=30, alpha=.55, color=cl[r], label=r, density=True)
ax[1].legend(); ax[1].set_title("Distribución semanal"); ax[1].set_xlabel("incumplimiento")
for r, g in fr.iterrows(): ax[2].scatter(g.costo_por_ot / 1e3, g.incumpl, s=110, edgecolor="k", color=cl.get(r.split("_")[0], "#C8641A"), label=r)
for r, g in fr.iterrows(): ax[2].annotate(r.replace("ORTOOLS", "OR"), (g.costo_por_ot / 1e3, g.incumpl), textcoords="offset points", xytext=(6, 6), fontsize=8)
ax[2].set(xlabel="costo por OT (miles COP)", ylabel="incumplimiento medio", title="Frontera: más cumplimiento cuesta más traslado")
plt.tight_layout(); plt.savefig(FIG/"a8_ortools.png", bbox_inches="tight"); plt.show()
""")
    md(r"""
**Interpretación.** El plan de OR-Tools baja el incumplimiento del ANS de **17,9 % (FIFO)** y **10,6 % (regla optimizada)** a **6,5 %**, y deja unas **25 OT vencidas** abiertas por semana frente a 39 y 74. La diferencia con la regla optimizada es de unos 4 puntos porcentuales (IC 95 % pareado, aproximadamente de −4,5 a −3,8) y el plan de OR-Tools gana en el 98 % de las semanas simuladas. El costo por OT casi no cambia (≈ +1 %) porque se completa un número parecido de OT; lo que sube es el desplazamiento (≈ +3 %), el precio de repartir el trabajo para salvar más OT antes de que venzan. Bajar el peso del traslado (`w_desp` de 4 a 2 o a 1) reduce el incumplimiento a cerca de 5 %, pero con más kilómetros y mayor costo por OT: es una **perilla de decisión** de la empresa, no una única respuesta correcta. Las dos variantes con `w_desp` 1 y 2 se corrieron con 60 semanas y no con 120.

**Por qué gana.** La regla optimizada decide cada OT con un índice y no ve el conjunto; el modelo de OR-Tools sabe que la capacidad de una cuadrilla es un límite y reparte el día para que quepan **las OT más urgentes de todas las cuadrillas a la vez**, en lugar de que una cuadrilla gaste su jornada en OT que podían esperar. **Límites:** se resuelve con estimaciones de tiempos (no con los tiempos reales, que son aleatorios), las 120 semanas son una muestra de las 1.000 del experimento A4, y el valor de cada OT ($v_o$) es una función diseñada, no ajustada con datos.
""")
