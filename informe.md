---
title: "Gemelos digitales para la toma de decisiones: programación de cuadrillas y calidad del aire en el Valle de Aburrá"
subtitle: "Taller Final · Modelos y Simulación"
author:
  - "Integrantes: [nombres del equipo]"
  - "Docente: Miguel A. Becerra, PhD"
date: "Institución Universitaria Pascual Bravo · Medellín, noviembre de 2026"
lang: es-CO
toc-title: "Contenido"
---

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

## Resumen

Un gemelo digital es una representación de un sistema real que se mantiene sincronizada con sus datos y que se usa para decidir: antes de intervenir el sistema, se prueban las alternativas sobre la copia. Este trabajo cierra la secuencia de talleres del curso construyendo dos gemelos digitales y un estudio introductorio de teoría del caos.

El **primer gemelo** representa la operación de 40 cuadrillas que atienden órdenes de trabajo (OT) en cinco subzonas de Antioquia. Reutiliza la calibración de los Talleres 1 y 2 y agrega el ciclo propio de un gemelo: observar, sincronizar, experimentar con siete reglas de programación sobre los mismos futuros posibles, decidir y aplicar. Frente a la línea base (orden de llegada y selección aleatoria), una regla optimizada que considera el vencimiento, el desplazamiento y la disponibilidad de cuadrillas en otras subzonas reduce el incumplimiento semanal del acuerdo de nivel de servicio (ANS) de 18,0 % a 10,5 % y completa 37 OT más por semana con un costo por OT similar. Operando 20 días, el gemelo reduce la deuda de ANS un 22,6 % frente a FIFO. Su calibración de 2025 se validó con datos de 2026 que el modelo no conocía.

El **segundo gemelo**, de tema libre, representa la calidad del aire en 8 estaciones del Valle de Aburrá con los datos horarios de 2017 de la red SIATA. Pronostica con 300 escenarios la probabilidad de que el promedio diario de PM2.5 supere 37 µg/m³ al día siguiente. En el periodo de prueba detecta el 84 % de los episodios (AUC = 0,94), supera a la regla de persistencia y permite evaluar una medida de contingencia antes de aplicarla.

Ambos gemelos usan además **Google OR-Tools (CP-SAT)** para optimizar. En el de cuadrillas, un modelo de asignación con capacidad que reparte todo el trabajo del día reduce el incumplimiento a 6,5 % (frente a 17,9 % de FIFO y 10,6 % de la regla optimizada en 120 semanas de prueba). En el de aire, un modelo de mochila de elección múltiple decide en qué zonas aplicar la contingencia vehicular con un presupuesto limitado, y se acompaña de un **mapa de calor por zonas** del valle elaborado con GeoPandas.

La **teoría del caos** se estudia con el sistema de Lorenz y el mapa logístico, y se contrasta con los dos gemelos: la atmósfera tiene un horizonte de predicción limitado, mientras que la programación de cuadrillas resultó estocástica pero no caótica.

**Palabras clave:** gemelo digital, simulación de Montecarlo, programación de cuadrillas, calidad del aire, PM2.5, asimilación de datos, teoría del caos.

## 1. Introducción

En los Talleres 1 y 2 se caracterizó la incertidumbre de una operación de cuadrillas y se construyó un simulador de Montecarlo para comparar reglas de atención. Ese simulador respondía preguntas sobre una semana típica. Un gemelo digital va un paso más allá: se conecta al estado actual del sistema, se actualiza cuando llegan datos nuevos y responde preguntas sobre **lo que conviene hacer a partir de ahora**.

El laboratorio de gemelos digitales del curso resume la idea en una frase: *sistema identificado + datos actualizados + modelo validado para una decisión*. Este taller aplica esa definición a dos sistemas distintos. El primero es el mismo de los talleres anteriores, para cerrar el ciclo. El segundo es un tema elegido por el equipo, la calidad del aire en el Valle de Aburrá, que además permite conectar con la teoría del caos, porque la atmósfera es el ejemplo clásico de sistema caótico.

## 2. Objetivos

**General.** Construir y evaluar dos gemelos digitales que apoyen decisiones operativas bajo incertidumbre, y analizar desde la teoría del caos los límites de su capacidad de predicción.

**Específicos.**

1. Construir un gemelo de la programación de cuadrillas que sincronice el estado de las OT y compare reglas de programación contra una línea base de orden de llegada y selección aleatoria.
2. Diseñar una regla de programación optimizada que considere el desplazamiento y las cuadrillas disponibles, y ajustarla por simulación.
3. Explicar cómo se modeló cada variable y validar el modelo con datos no usados en su calibración.
4. Construir un segundo gemelo, de tema libre, sobre la calidad del aire del Valle de Aburrá, validando primero el conjunto de datos.
5. Estudiar la sensibilidad a las condiciones iniciales (Lorenz, mapa logístico) y relacionarla con la frecuencia de sincronización de los gemelos.

## 3. Marco teórico

### 3.1 Gemelo digital

Grieves y Vickers (2017) definen el gemelo digital como un conjunto de información que describe un producto o proceso físico y que se mantiene vinculado a él durante su operación. El Digital Twin Consortium (2020) agrega que la sincronización tiene una frecuencia y una fidelidad especificadas. En la práctica, un gemelo tiene cuatro piezas:

- un **estado** que se copia del sistema real (sincronización);
- un **modelo** que proyecta ese estado hacia el futuro;
- **experimentos** que comparan alternativas antes de aplicarlas;
- una **validación** continua con datos nuevos.

Si la copia no se actualiza, el gemelo envejece: decide sobre un sistema que ya cambió.

### 3.2 Reglas de despacho y optimización por simulación

Las reglas FIFO, vencimiento más próximo (EDD), menor duración (SPT) y menor holgura son clásicas en programación de operaciones (Pinedo, 2016). Cuando el sistema es demasiado complejo para optimizarlo de forma analítica, se puede usar **optimización por simulación**: se parametriza una regla, se evalúa cada combinación de parámetros en muchos escenarios simulados y se elige la mejor. Para no premiar el azar, la elección se hace en unos escenarios (entrenamiento) y la evaluación en otros distintos (prueba).

Cuando el problema se puede escribir como un modelo matemático con restricciones, se resuelve con un solver. **Google OR-Tools** incluye CP-SAT, un solver de programación por restricciones con variables enteras (Perron & Didier, 2024). Los dos problemas de este trabajo son de la familia de la **mochila** (Martello & Toth, 1990): repartir un recurso limitado (la jornada de las cuadrillas o el presupuesto de la contingencia) entre opciones con distinto beneficio.

### 3.3 Asimilación de datos y pronóstico por conjuntos

En meteorología, cada nueva observación corrige el estado del modelo; esto se llama **asimilación de datos** (Kalnay, 2003). Como el estado nunca se conoce con exactitud, el pronóstico se hace con un **conjunto** de trayectorias posibles, lo que permite expresar el resultado como una probabilidad. Es la misma idea de Montecarlo aplicada a un sistema que se actualiza cada hora.

### 3.4 Teoría del caos

Un sistema caótico es determinista pero sensible a las condiciones iniciales: dos estados casi iguales se separan exponencialmente a una tasa λ, el **exponente de Lyapunov**. Si el error inicial es δ₀ y la tolerancia es Δ, el horizonte útil de predicción es aproximadamente T ≈ (1/λ)·ln(Δ/δ₀) (Strogatz, 2015). Lorenz (1963) descubrió este fenómeno en un modelo simplificado de convección atmosférica, de donde viene la expresión "efecto mariposa".

## 4. Metodología

### 4.1 Datos

**Gemelo 1.** Se usaron los datos del Taller 2: el caso de 11.724 OT de junio a agosto de 2025 (archivos 03 y 04), las 40 cuadrillas con sus coordenadas, tarifas y especialidad (05), el calendario (06) y los eventos del ANS (07). Para la validación temporal se usaron las OT de 2026 de la base completa (01 y 02).

**Gemelo 2.** Se usaron 142 archivos horarios de calidad del aire y meteorología de 2017 de la red SIATA del Valle de Aburrá, más el catálogo de ubicación de estaciones. La validación del conjunto de datos se describe en la sección 6.1.

### 4.2 Arquitectura común de los dos gemelos

**Tabla 1.** Correspondencia entre los elementos del gemelo y cada caso.

| Elemento | Gemelo 1: cuadrillas | Gemelo 2: calidad del aire |
|---|---|---|
| Sistema real | Operación diaria de 40 cuadrillas | PM2.5 horario en 8 estaciones |
| Estado sincronizado | OT abiertas, vencimientos, intentos, cuadrillas | Anomalía de PM2.5 de las últimas 24 h |
| Frecuencia | Diaria | Horaria |
| Modelo | Simulación de eventos con tiempos calibrados | Ciclo diario + autoregresión con memoria de 24 h |
| Experimento | 7 reglas × 20 futuros × 3 días | 300 escenarios para las próximas 30 h |
| Decisión | Regla de programación del día siguiente | Emitir o no una alerta para mañana |
| Validación | Distribuciones 2025 frente a datos de 2026 | Enero–agosto para ajustar; septiembre–diciembre para probar |

### 4.3 La "realidad" en el Gemelo 1

Como no hay una operación real conectada, la realidad se simula con su propia semilla. El gemelo **no ve** los tiempos reales que vendrán: solo observa lo que reportaría un sistema de información (OT abiertas, vencimientos, intentos) y, cada vez que experimenta, vuelve a sortear los tiempos de las OT abiertas y las llegadas futuras. Así se respeta la separación entre lo que se sabe al decidir y lo que solo se sabe después, que fue un criterio central del Taller 2.

## 5. Gemelo 1: programación de cuadrillas

### 5.1 Cómo se modeló cada variable

**Tabla 2.** Variables del Gemelo 1.

| Variable | Tipo | Modelo | Evidencia |
|---|---|---|---|
| Llegadas de OT por día | Aleatoria | Binomial negativa: media 222 los lunes y 188 los demás días | Archivo 03; varianza mayor que la media |
| Atributos de cada OT | Aleatoria | Remuestreo de las 11.153 OT aptas reales | Archivo 03 |
| Días restantes del ANS | Parámetro | Corregidos por fuga de información en 70 OT | Archivos 03 y 07 |
| Tiempo de servicio | Aleatoria | Tiempo planeado × lognormal por complejidad | KS = 0,008, mejor de 4 candidatas |
| Desplazamiento | Aleatoria | Media del municipio × gamma (k = 12,3) | El municipio explica el 96 % de la variación |
| Apoyo entre subzonas | Derivada | Distancia entre bases × 1,3 / velocidad rural | Coordenadas del archivo 05 |
| Incidente | Aleatoria | Probabilidad logística que crece con la posición en la jornada | Prueba de razón de verosimilitud |
| Visita fallida | Aleatoria | 4,4 % (4,8 % con incidente); la OT vuelve al día siguiente | Archivo 04 |
| Disponibilidad de cuadrillas | Aleatoria | Cada cuadrilla trabaja el día con probabilidad 0,96 | Supuesto ilustrativo |
| Costo | Derivada | 13.218 + horas × tarifa + km × tarifa por visita | R² = 0,997 |
| Regla de programación | Decisión | 7 reglas (ver 5.2) | Laboratorio del curso |

### 5.2 Reglas comparadas y línea base

- **Línea base:** FIFO (orden de llegada) y selección aleatoria, como indica el laboratorio del curso.
- **Del laboratorio:** vencimiento más próximo, menor duración estimada y menor holgura.
- **Del Taller 2:** urgencia difusa (índice Mamdani de prioridad y días restantes).
- **Propuesta:** regla optimizada. Atiende primero las OT a θ días o menos de vencer, por vencimiento y cercanía. Luego ordena el resto por desplazamiento ponderado. Si una cuadrilla no tiene en su subzona ninguna OT que quepa en la jornada, apoya otra subzona de su especialidad, sumando el traslado entre bases.

### 5.3 Optimización por simulación

Se probaron 40 combinaciones de θ (0, 1, 2, 3, 5 días), peso del desplazamiento w (0; 0,5; 1; 2) y apoyo entre subzonas (sí o no) en 200 semanas de entrenamiento. El umbral y el peso cambiaron poco el resultado; lo decisivo fue **permitir el apoyo entre subzonas**. Se eligió θ = 2, w = 1 con apoyo, que queda a 0,2 puntos porcentuales del mejor incumplimiento y tiene menor costo por OT.

![Búsqueda en malla de la regla optimizada](../figs/a3_grid.png){width=16cm}

*Figura 1. Incumplimiento medio de cada combinación en entrenamiento (izquierda) y su relación con el costo (derecha).*

### 5.4 Evaluación en 1.000 semanas de prueba

**Tabla 3.** Resultados por regla (1.000 semanas distintas de las de entrenamiento; las mismas semanas para todas las reglas).

| Regla | Incumplimiento medio | P95 | P(incumpl. > 15 %) | OT completadas | Costo por OT (COP) |
|---|---|---|---|---|---|
| FIFO (línea base) | 18,0 % | 22,0 % | 91,0 % | 461 | 239.068 |
| Aleatoria (línea base) | 24,9 % | 29,1 % | 100 % | 468 | 234.304 |
| Vencimiento | 13,2 % | 18,4 % | 28,5 % | 468 | 233.870 |
| Menor duración | 21,6 % | 25,5 % | 100 % | 486 | 212.908 |
| Menor holgura | 13,4 % | 18,8 % | 33,0 % | 466 | 236.095 |
| Urgencia difusa | 18,6 % | 23,6 % | 87,9 % | 463 | 235.992 |
| **Optimizada** | **10,5 %** | **15,0 %** | **4,6 %** | **498** | 239.477 |

![Comparación de reglas](../figs/a4_reglas.png){width=16cm}

*Figura 2. Incumplimiento semanal por regla, compromiso entre costo y ANS, y distribución de la línea base frente a la regla optimizada.*

La regla optimizada fue mejor que FIFO en el 100 % de las semanas. Completa 37 OT más por semana y su costo por OT es prácticamente el mismo que el de FIFO. Recorre más kilómetros por los apoyos entre subzonas, pero los compensa con más trabajo terminado. La regla de menor duración es la más barata, pero deja vencer las OT largas o lejanas. La urgencia difusa del Taller 2 no mejoró a FIFO: el índice es útil para clasificar riesgo, pero usado solo como orden de atención no aprovecha la capacidad disponible.

### 5.5 El gemelo en operación

Se simularon 20 días hábiles en 6 realidades distintas. El gemelo se sincronizó cada mañana, probó las 7 reglas con 20 futuros a 3 días y aplicó la mejor. Para este experimento se usó la **jornada efectiva que muestran los datos (≈ 850 min)**. Los registros históricos indican 4,9 OT y 851 minutos por cuadrilla al día, y un gemelo debe reproducir el sistema tal como opera; con la jornada nominal de 540 minutos la operación colapsa con cualquier regla, como se encontró en el Taller 2.

**Tabla 4.** Operación de 20 días (promedio de 6 realidades).

| Modo de operación | OT completadas | Terminadas tarde | Abiertas vencidas al final | Deuda de ANS | vs FIFO |
|---|---|---|---|---|---|
| FIFO fija | 2.609 | 420 | 718 | 1.138 | — |
| Aleatoria fija | 2.617 | 106 | 828 | 934 | −17,9 % |
| Optimizada fija | 2.781 | 349 | 557 | 905 | −20,5 % |
| **Gemelo diario** | 2.768 | 310 | 572 | **881** | **−22,6 %** |

La *deuda de ANS* suma las OT terminadas tarde y las que siguen abiertas ya vencidas, para no premiar a una regla que simplemente deja de atender las vencidas. La aleatoria termina pocas tarde porque abandona las más antiguas. El gemelo eligió la regla optimizada el 88 % de los días y cambió a otras (menor duración, FIFO) cuando el estado sincronizado lo justificaba.

![Operación del gemelo](../figs/a5_operacion.png){width=16cm}

*Figura 3. Deuda de ANS acumulada y producción acumulada en los 20 días.*

**Frecuencia de sincronización.** Pasar de sincronizar a diario a hacerlo una sola vez al inicio aumentó la deuda cerca de 2 %. La diferencia es pequeña porque el gemelo casi siempre llega a la misma regla; el valor de sincronizar crece cuando las condiciones cambian a mitad del periodo.

**Recursos.** Con las mismas 40 cuadrillas redistribuidas según la carga, la regla optimizada baja el incumplimiento semanal a 4,3 %. Con 50 cuadrillas baja a 2,4 %.

### 5.6 Validación temporal con 2026

**Tabla 5.** Parámetros calibrados con 2025 frente a lo observado en 2026.

| Variable | Calibrado 2025 | Observado 2026 | KS |
|---|---|---|---|
| Servicio, complejidad alta (log real/planeado) | μ = 0,151; σ = 0,280 | μ = 0,147; σ = 0,278 | 0,013 |
| Servicio, complejidad media | μ = 0,025; σ = 0,276 | μ = 0,031; σ = 0,276 | 0,014 |
| Servicio, complejidad baja | μ = −0,090; σ = 0,278 | μ = −0,092; σ = 0,280 | 0,009 |
| Desplazamiento / media del municipio | 1,000 | 0,996 | 0,091 |
| Incidentes por visita | 5,1 % | 5,4 % | — |
| OT liberadas por semana | 973 | 912 | — |

Los tiempos y los incidentes se mantienen estables, así que el gemelo puede operar en 2026 sin recalibrarlos. El volumen semanal bajó cerca de 6 %: esa es la parte del modelo que conviene actualizar.

### 5.7 Optimización con Google OR-Tools

La regla optimizada decide una OT a la vez. Se probó reemplazarla por un modelo de **asignación con capacidad** resuelto cada mañana y por especialidad con CP-SAT. La variable x(o,k) vale 1 si la OT o se asigna a la cuadrilla k. Se maximiza el valor de las OT salvadas menos el traslado ponderado, con dos restricciones: cada OT va a lo sumo a una cuadrilla y la suma de traslado y servicio estimados de cada cuadrilla cabe en la jornada. El valor de una OT crece cuanto más cerca está de vencer; se permite el apoyo entre subzonas. El plan decide qué OT atiende primero cada cuadrilla; después el simulador sigue con el mismo despacho y las mismas fallas aleatorias de la regla optimizada. El solver se configuró de forma determinista (un hilo, límite de tiempo determinista, semilla fija) para que cada semana dé siempre el mismo resultado.

**Tabla 3b.** Regla con OR-Tools frente a las demás (120 semanas de prueba, las mismas para todas las reglas).

| Regla | Incumplimiento medio | OT completadas | Abiertas vencidas | Desplazamiento (min) | Costo por OT (COP) |
|---|---|---|---|---|---|
| FIFO | 17,9 % | 460 | 74,4 | 24.092 | 238.567 |
| Optimizada | 10,6 % | 498 | 38,7 | 28.002 | 239.571 |
| **OR-Tools** | **6,5 %** | 497 | **25,5** | 28.738 | 241.954 |

La diferencia entre OR-Tools y la regla optimizada es de −4,1 puntos porcentuales (IC 95 % pareado: −4,5 a −3,8) y OR-Tools es mejor en el 98 % de las semanas; frente a FIFO es mejor en el 100 %. El costo por OT casi no cambia (+1 %) y el desplazamiento sube cerca de 3 %. Bajar el peso del traslado a 2 o a 1 lleva el incumplimiento a 5,2 % y 5,0 % (con 60 semanas), con más desplazamiento y más costo por OT: es una perilla de decisión de la empresa. Gana porque ve el conjunto: reparte el día para que quepan las OT más urgentes de todas las cuadrillas a la vez. Límites: usa tiempos estimados y no los reales, y la función de valor de cada OT es un diseño, no un ajuste a datos.

![OR-Tools en el gemelo de cuadrillas](../figs/a8_ortools.png){width=16cm}

*Figura 3b. Incumplimiento semanal con OR-Tools, su distribución y la frontera entre cumplimiento y desplazamiento.*

## 6. Gemelo 2: calidad del aire y clima en el Valle de Aburrá

### 6.1 Validación del conjunto de datos

- **Volumen:** 142 archivos CSV, 20 estaciones con datos y 103.872 registros estación-hora.
- **Integridad:** no hay duplicados y la malla horaria es continua. La estación 90 (Sabaneta) aparece en el catálogo de ubicaciones, pero no tiene archivos.
- **Ausentes:** vienen como −9999 (−9990 y −9993 en meteorología). Además, cada variable trae una **bandera de calidad**: 1 es dato válido y 151 es inválido. Ambos se convierten en faltantes en una copia de análisis; los archivos originales no se modifican.
- **Variables utilizables:**
  - PM2.5 queda con 88,6 % de datos válidos.
  - PM1 y partículas suspendidas totales están vacíos todo el año y se descartan.
  - La presión tiene muchos datos marcados como inválidos (49 % válidos) y no se usa.
- **Estaciones del gemelo:** solo 8 (3, 12, 25, 28, 31, 38, 44 y 48) tienen PM2.5 y meteorología todo el año. Las demás se incorporaron a la red entre julio y octubre.

![Validación del dataset](../clima/figs_clima/b1_validacion.png){width=16cm}

*Figura 4. Cobertura de PM2.5 válido por estación y mes, y ubicación de las estaciones.*

### 6.2 Cómo se modeló cada variable

**Tabla 6.** Variables del Gemelo 2.

| Variable | Tipo | Modelo |
|---|---|---|
| PM2.5 horario | Estado observado | log(PM2.5 + 1), para estabilizar la varianza |
| Ciclo diario | Parámetro | Media por hora para día laboral, sábado y domingo/festivo |
| Anomalía | Estado del gemelo | Autoregresión con las dos horas previas y la media de las últimas 24 h |
| Choque aleatorio | Aleatoria | Remuestreo de residuos (colas más pesadas que la normal: curtosis 5,4) |
| Lluvia, viento, radiación, humedad, temperatura | Explicativas | Regresión de la anomalía (modelo explicativo) |
| Umbral | Parámetro | Promedio de 24 h > 37 µg/m³ (Resolución 2254 de 2017) |
| Contingencia vehicular | Escenario | Reduce la parte de PM2.5 sobre el fondo de 6:00 a 20:00 en días laborales |

El PM2.5 tiene un ciclo diario muy marcado: un pico a las 8 a. m. por el tráfico, que en domingos y festivos casi desaparece. El viento y la lluvia lo reducen. Como el gemelo no conoce la meteorología del día siguiente, usarla con valores típicos no mejoró el pronóstico; se usa para explicar, no para pronosticar.

![Modelo de calidad del aire](../clima/figs_clima/b3_modelo.png){width=16cm}

*Figura 5. Ciclo diario por tipo de día, efecto de la meteorología y promedio diario de la estación 25.*

### 6.3 El gemelo en operación y el valor de sincronizar

El gemelo de cada estación recibe cada hora la medición, corrige su estado y mantiene 300 futuros posibles. La Figura 6 muestra una semana de octubre con una caída simulada de la conexión de 48 horas: mientras no hay datos, la banda de incertidumbre se ensancha hasta parecerse al ciclo típico, y al volver la señal el gemelo se corrige de inmediato.

![Operación del gemelo de aire](../clima/figs_clima/b4_operacion.png){width=16cm}

*Figura 6. Pronóstico del gemelo de la estación 25 con sincronización horaria y durante una caída de 48 h.*

**Tabla 7.** Error del pronóstico según las horas sin sincronizar (estación 25, periodo de prueba).

| Horas sin datos | RMSE (µg/m³) | % del error del ciclo típico |
|---|---|---|
| 1 | 7,2 | 72 % |
| 3 | 8,5 | 85 % |
| 6 | 8,9 | 89 % |
| 12 | 9,8 | 98 % |
| 24 | 10,4 | 104 % |

El horizonte práctico de predictibilidad es de unas 12 horas. Después, el gemelo no sabe más que un promedio.

### 6.4 La decisión: alertas para el día siguiente

Cada día a las 6 p. m. el gemelo de cada estación calcula la probabilidad de que mañana se supere el límite de 37 µg/m³. El umbral de alerta p* = 0,20 se eligió en enero–agosto minimizando un costo ilustrativo (falsa alarma = 1; episodio no avisado = 5), y se evaluó en septiembre–diciembre.

**Tabla 8.** Alertas en el periodo de prueba (8 estaciones, 932 estación-días, 135 episodios).

| Regla | Aciertos | Falsas alarmas | No avisados | Detección | Costo | AUC |
|---|---|---|---|---|---|---|
| **Gemelo (p ≥ 0,20)** | 113 | 116 | 22 | **84 %** | **226** | **0,94** |
| Persistencia (ayer > 37) | 91 | 37 | 44 | 67 % | 257 | 0,90 |
| Nunca alertar | 0 | 0 | 135 | 0 % | 675 | — |
| Siempre alertar | 135 | 797 | 0 | 100 % | 797 | — |

Las probabilidades del gemelo son confiables: cuando pronostica 30 %, el episodio ocurre cerca de 30 % de las veces (Figura 7). El umbral se puede ajustar según cuánto pese una falsa alarma frente a un episodio no avisado.

![Alertas](../clima/figs_clima/b5_alertas.png){width=16cm}

*Figura 7. Elección del umbral en entrenamiento y diagrama de confiabilidad en prueba.*

### 6.5 Experimento: contingencia vehicular

**Tabla 9.** Días-estación con excedencia esperados (septiembre–diciembre, 8 estaciones).

| Reducción de emisiones de tráfico | Días con excedencia esperados | Cambio |
|---|---|---|
| 0 % | 152 | — |
| 10 % | 133 | −12 % |
| 20 % | 115 | −24 % |
| 30 % | 98 | −35 % |

El escenario es ilustrativo (no se basa en un inventario de emisiones), pero muestra la función del gemelo: estimar el efecto de una medida antes de decretarla.

### 6.6 Mapa de calor por zonas

A partir de la sugerencia del docente de usar librerías geoespaciales, se elaboró un croquis del valle con **GeoPandas, Shapely y PyProj**, la misma pila (GDAL, GEOS y PROJ) sobre la que funciona QGIS. QGIS es una aplicación de escritorio y no se pudo instalar en el entorno de trabajo; con estas librerías se hicieron las operaciones equivalentes: reproyección de la capa a EPSG:3116, unión espacial de cada estación con su municipio, recorte y simplificación de los polígonos, interpolación IDW (potencia 2, malla de 0,3 km) y estadística zonal (promedio de la superficie dentro de cada municipio). Los límites son del Marco Geoestadístico Nacional (DANE, 2018); el río Medellín es un trazo esquemático.

![Mapa de calor por zonas](../clima/figs_clima/b7_mapa_calor.png){width=16cm}

*Figura 7b. Mapa de calor por zonas: superficie IDW a las 8:00 de un día laboral y promedios zonales de un día laboral y de un domingo o festivo.*

A las 8:00 de un día laboral el promedio zonal es más alto en el sur del valle (Sabaneta ≈ 41 µg/m³, Itagüí ≈ 39, Caldas y La Estrella ≈ 38) y más bajo en el norte (Barbosa ≈ 23, Copacabana ≈ 27, Bello ≈ 29). En domingo y festivo el PM2.5 típico baja en todas las estaciones con datos. El mapa es una **suposición espacial** (dos puntos cercanos se parecen): lejos de las estaciones el valor es una estimación. El mismo mapa se programó de forma interactiva en `gemelo_clima.html`, con controles de hora, mes y tipo de día, vista continua o por municipio, y el efecto de la contingencia.

### 6.7 Optimización con Google OR-Tools: ¿dónde aplicar la contingencia?

En 6.5 la medida se aplicaba igual en todas partes. Aquí se pregunta dónde conviene aplicarla con un presupuesto B limitado. Es una **mochila de elección múltiple** que se resuelve con CP-SAT: la variable x(s,j) vale 1 si la estación o zona s recibe el nivel de reducción j (0, 10, 20 o 30 %); cada zona recibe exactamente un nivel, el gasto total no supera B y se minimiza la suma de los días de excedencia esperados d(s,j) de las opciones elegidas, que el gemelo calcula con 300 escenarios. Los costos por nivel son **ilustrativos** (proporcionales al tráfico de la zona).

**Tabla 9b.** Plan óptimo según el presupuesto (suma de 8 estaciones, septiembre–diciembre).

| Presupuesto | Días de excedencia esperados | Evitados | Estaciones con medida |
|---|---|---|---|
| 0 | 161,8 | — | ninguna |
| 40 | 147,6 | 14,2 | 12 (20 %) y 48 (10 %) |
| 100 | 125,0 | 36,8 | 12 y 48 al 30 %; 25 y 31 al 10 % |
| 155 | 112,9 | 48,9 | 12, 25, 31 y 48 al 30 %; 28 al 20 % |
| Uniforme 20 % (costo 159) | 122,9 | 38,9 | todas |

![Frontera de la optimización de la contingencia](../clima/figs_clima/b8_ortools_contingencia.png){width=16cm}

*Figura 7c. Frontera presupuesto–días esperados del plan óptimo frente a la reducción uniforme, y zonas elegidas según el presupuesto.*

El óptimo concentra la medida donde hay más días por evitar por unidad de costo, sobre todo en la estación 48, y deja sin medida las zonas que casi nunca exceden el límite (3, 38 y 44). Con unas 155 unidades deja 113 días esperados frente a 123 de la medida uniforme, y con 100 unidades (37 % menos de presupuesto) llega a 125, casi lo mismo. El resultado depende de los costos, que son supuestos, y de que la reducción de tráfico se traduzca en la reducción de PM2.5 supuesta en 6.5.

## 7. Teoría del caos

### 7.1 Sistema de Lorenz

Dos trayectorias del sistema de Lorenz (σ = 10, ρ = 28, β = 8/3) que empiezan a 10⁻⁸ de distancia se separan exponencialmente. El exponente de Lyapunov estimado es λ ≈ 0,92 por el método de renormalización de Benettin, y 0,91 a partir de la pendiente de separación. Con un error inicial de 10⁻⁸ y una tolerancia de 1, el horizonte de predicción es de unas 20 unidades de tiempo: mejorar la medición inicial cien veces solo alarga ese horizonte en ln(100)/λ ≈ 5 unidades.

![Lorenz](../figs/c1_lorenz.png){width=16cm}

*Figura 8. Atractor de Lorenz, dos trayectorias casi idénticas y crecimiento exponencial de su separación.*

### 7.2 Mapa logístico

El mapa xₙ₊₁ = r·xₙ(1 − xₙ) pasa de un equilibrio a ciclos de 2, 4, 8… y luego al caos. El exponente de Lyapunov se vuelve positivo en r ≈ 3,571; el valor teórico es 3,5699.

![Mapa logístico](../figs/c2_logistico.png){width=14cm}

*Figura 9. Diagrama de bifurcación y exponente de Lyapunov del mapa logístico.*

### 7.3 ¿Hay efecto mariposa en los gemelos?

En el **Gemelo 1** se alargó el servicio de una sola OT entre 1 y 60 minutos y se midió cuántas asignaciones de la semana cambiaban. Incluso con 60 minutos cambió menos del 2,2 %. La programación es **estocástica pero no caótica**: las reglas deciden con tiempos estimados, y solo una perturbación que cruza un umbral (otra cuadrilla queda libre antes, o una OT deja de caber en la jornada) altera la cascada.

En el **Gemelo 2** el error crece con las horas sin datos y alcanza el del promedio en unas 12 horas. Aquí el error se satura en lugar de crecer sin límite porque el modelo es estadístico y estable; en un modelo físico de la atmósfera el crecimiento inicial es exponencial, como en Lorenz.

**Consecuencia práctica:**

- Un sistema caótico, como la atmósfera, obliga a sincronizar con mucha frecuencia y a pronosticar con conjuntos de escenarios.
- Un sistema estocástico no caótico, como la programación de cuadrillas, permite planear algunos días con una sincronización diaria.

![Efecto mariposa en la programación](../figs/c3_mariposa.png){width=12cm}

*Figura 10. Porcentaje de asignaciones que cambian al perturbar una OT.*

## 8. Conclusiones

1. Un gemelo digital se diferencia de una simulación por tres cosas: se sincroniza con el estado real, decide sobre lo que viene a partir de ahora y se valida continuamente. Los dos gemelos construidos cumplen esas tres condiciones.
2. En las cuadrillas, la mejora más grande no viene del orden de atención sino de **usar las cuadrillas disponibles en otras subzonas**. La regla optimizada reduce el incumplimiento de 18,0 % a 10,5 % sin subir el costo por OT.
3. El gemelo de cuadrillas confirma el hallazgo del Taller 2: con la jornada nominal la capacidad no alcanza; ninguna regla sustituye cuadrillas.
4. El gemelo de calidad del aire convierte datos horarios en una probabilidad útil para decidir alertas: detecta el 84 % de los episodios del día siguiente y es mejor que la regla de persistencia.
5. Optimizar con un solver (Google OR-Tools) supera a las reglas locales: en las cuadrillas baja el incumplimiento a 6,5 % frente a 10,6 % de la regla optimizada, y en el aire concentra la contingencia donde rinde más (113 días esperados frente a 123 de una medida uniforme con el mismo presupuesto).
6. La teoría del caos explica por qué el gemelo de aire pierde capacidad de predicción en horas y el de cuadrillas no: la frecuencia de sincronización se debe ajustar a la naturaleza del sistema.

## 9. Limitaciones y trabajo futuro

- **Datos sintéticos (Gemelo 1).**
  - La operación de cuadrillas usa datos sintéticos pedagógicos.
  - La disponibilidad de cuadrillas (96 %) es un supuesto.
  - La jornada efectiva de 850 minutos sale de los registros, no de un contrato.
- **Alcance del Gemelo 2.**
  - Usa un solo año y no incorpora pronóstico meteorológico.
  - El mapa usa límites municipales simplificados y un río esquemático; el IDW supone que lo cercano se parece. Los costos del optimizador de contingencia son ilustrativos.
  - Cada estación es independiente: no se modela el transporte de contaminantes entre estaciones.
- **Trabajo futuro.**
  - Conectar el Gemelo 2 a un pronóstico meteorológico real.
  - Modelar la correlación entre estaciones.
  - En el Gemelo 1, agregar rutas entre OT y turnos.

## Referencias

Benettin, G., Galgani, L., Giorgilli, A., & Strelcyn, J.-M. (1980). Lyapunov characteristic exponents for smooth dynamical systems. *Meccanica, 15*, 9–20.

Box, G. E. P., Jenkins, G. M., Reinsel, G. C., & Ljung, G. M. (2015). *Time series analysis: Forecasting and control* (5.ª ed.). Wiley.

Digital Twin Consortium. (2020). *Definition of a digital twin*.

Grieves, M., & Vickers, J. (2017). Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems. En F.-J. Kahlen, S. Flumerfelt & A. Alves (Eds.), *Transdisciplinary perspectives on complex systems* (pp. 85–113). Springer.

Kalnay, E. (2003). *Atmospheric modeling, data assimilation and predictability*. Cambridge University Press.

Law, A. M. (2015). *Simulation modeling and analysis* (5.ª ed.). McGraw-Hill.

Lorenz, E. N. (1963). Deterministic nonperiodic flow. *Journal of the Atmospheric Sciences, 20*(2), 130–141.

Ministerio de Ambiente y Desarrollo Sostenible. (2017). *Resolución 2254 de 2017, por la cual se adopta la norma de calidad del aire ambiente*.

Martello, S., & Toth, P. (1990). *Knapsack problems: Algorithms and computer implementations*. Wiley.

Perron, L., & Didier, F. (2024). *CP-SAT*. Google OR-Tools. https://developers.google.com/optimization

Jordahl, K., et al. (2020). *geopandas/geopandas* (Zenodo). https://doi.org/10.5281/zenodo.3946761

Shepard, D. (1968). A two-dimensional interpolation function for irregularly-spaced data. *Proceedings of the 23rd ACM National Conference*, 517–524.

Pinedo, M. L. (2016). *Scheduling: Theory, algorithms, and systems* (5.ª ed.). Springer.

Strogatz, S. H. (2015). *Nonlinear dynamics and chaos* (2.ª ed.). Westview Press.

Wilks, D. S. (2019). *Statistical methods in the atmospheric sciences* (4.ª ed.). Elsevier.

## Anexo. Reproducibilidad

- **Notebooks:**
  - `TallerFinal_Gemelo_Cuadrillas_Caos.ipynb` (Gemelo 1 y teoría del caos).
  - `TallerFinal_Gemelo2_Clima_Aire.ipynb` (Gemelo 2).
- **Código:** `twin_core.py`, `calib.py`, `fuzzy_ot.py`, `ortools_opt.py`, `load_aire.py`, `clima_core.py`, `prepara_mapa.py`, `mapa_estatico.py`, `ortools_clima.py`.
- **Dependencias nuevas:** `ortools`, `geopandas`, `shapely`, `pyproj`.
- **Semillas:**
  - Realidad del Gemelo 1: 42–47.
  - Gemelo: 777.
  - Optimización: entrenamiento 100000–100199 y prueba 200000–200999.
- **Gemelos interactivos:** `gemelo_cuadrillas.html` y `gemelo_clima.html` (mapa de calor y optimizador) funcionan sin conexión.
- **Advertencia:** los resultados del Gemelo 1 son simulados con datos sintéticos pedagógicos. Los del Gemelo 2 usan mediciones reales de 2017 de la red SIATA.
