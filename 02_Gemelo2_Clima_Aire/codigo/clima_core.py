"""Gemelo digital de calidad del aire y clima (SIATA 2017, Valle de Aburrá).

Modelo horario de PM2.5 en escala logarítmica:
    y_t = log(PM2.5_t + 1) = c(hora, tipo de día) + β·met_t + a_t
    a_t = φ1 a_{t-1} + φ2 a_{t-2} + φ3 · media(a_{t-24..t-1}) + ε_t
- c(h, d): ciclo diario por tipo de día (laboral, sábado, domingo/festivo).
- met_t: lluvia, viento, radiación, humedad y temperatura (solo en el modelo explicativo).
- a_t: anomalía con memoria horaria (φ1, φ2) y de varios días (φ3, media de 24 h).
  Es el "estado" que el gemelo sincroniza con cada observación.
Entrenamiento: enero–agosto 2017. Prueba: septiembre–diciembre 2017.
"""
import numpy as np
import pandas as pd

MET = ["lluvia", "viento", "radiacion", "humedad", "temperatura"]
FESTIVOS_2017 = pd.to_datetime(["2017-01-01", "2017-01-09", "2017-03-20", "2017-04-13", "2017-04-14", "2017-05-01", "2017-05-29",
                                "2017-06-19", "2017-06-26", "2017-07-03", "2017-07-20", "2017-08-07", "2017-08-21", "2017-10-16",
                                "2017-11-06", "2017-11-13", "2017-12-08", "2017-12-25"])
CORTE = pd.Timestamp("2017-09-01")
LIMITE_24H = 37.0      # Resolución 2254 de 2017 (MinAmbiente): PM2.5 promedio 24 h
H = pd.Timedelta(hours=1)


def serie_estacion(c, cod):
    s = c[c.codigoSerial == cod].set_index("Fecha_Hora").sort_index()
    idx = pd.date_range("2017-01-01", "2017-12-31 23:00", freq="h")
    s = s.reindex(idx)
    out = pd.DataFrame(index=idx)
    out["pm25"] = s.pm25
    out["lluvia"] = np.log1p(s.pliquida_ssr)
    out["viento"] = s.vviento_ssr
    out["radiacion"] = s.rglobal_ssr / 100
    out["humedad"] = s.haire10_ssr / 10
    out["temperatura"] = s.taire10_ssr
    out["hora"] = idx.hour
    dia = idx.normalize()
    out["tipo"] = np.where(dia.isin(FESTIVOS_2017) | (idx.dayofweek == 6), 2, np.where(idx.dayofweek == 5, 1, 0))
    out["y"] = np.log1p(out.pm25)
    return out


class ModeloAire:
    def ajustar(self, s, con_met=False):
        tr = s[s.index < CORTE]
        self.con_met = con_met
        self.ciclo = tr.groupby(["tipo", "hora"]).y.mean()
        base = tr.y - self._c(tr)
        X = tr[MET]
        self.mu_met, self.sd_met = X.mean(), X.std()
        self.met_clim = tr.groupby("hora")[MET].mean()
        if con_met:
            Z = ((X - self.mu_met) / self.sd_met)
            ok = base.notna() & Z.notna().all(axis=1)
            self.beta = np.linalg.lstsq(Z[ok].values, base[ok].values, rcond=None)[0]
            self.r2_met = 1 - np.var(base[ok].values - Z[ok].values @ self.beta) / np.var(base[ok].values)
        else:
            self.beta = np.zeros(len(MET)); self.r2_met = 0.0
        a = self.anomalia(tr)
        D = self._diseno(a)
        ok = D.notna().all(axis=1) & a.notna()
        self.phi = np.linalg.lstsq(D[ok].values, a[ok].values, rcond=None)[0]
        self.resid = (a[ok].values - D[ok].values @ self.phi)
        self.sigma = self.resid.std()
        self.fondo = np.nanpercentile(tr.pm25, 5)
        return self

    @staticmethod
    def _diseno(a):
        return pd.DataFrame({"a1": a.shift(1), "a2": a.shift(2), "m24": a.shift(1).rolling(24, min_periods=18).mean()})

    def _c(self, s):
        return pd.Series(self.ciclo.reindex(pd.MultiIndex.from_arrays([s.tipo, s.hora])).values, index=s.index)

    def _metz(self, s):
        Z = ((s[MET] - self.mu_met) / self.sd_met)
        clim = ((self.met_clim.loc[s.hora].set_index(s.index) - self.mu_met) / self.sd_met)
        return Z.fillna(clim).values

    def anomalia(self, s):
        if not self.con_met:
            return s.y - self._c(s)
        return s.y - self._c(s) - self._metz(s) @ self.beta

    def estado(self, s, t0):
        """Estado sincronizado en t0: últimas 24 anomalías observadas (faltantes rellenadas con el propio modelo)."""
        a = self.anomalia(s.loc[t0 - 72 * H: t0]).to_numpy(copy=True)
        for i in range(len(a)):                      # relleno de huecos con la predicción del modelo
            if np.isnan(a[i]):
                w = a[max(0, i - 24):i]; w = w[~np.isnan(w)]
                a1 = a[i - 1] if i >= 1 and not np.isnan(a[i - 1]) else 0.0
                a2 = a[i - 2] if i >= 2 and not np.isnan(a[i - 2]) else 0.0
                a[i] = self.phi[0] * a1 + self.phi[1] * a2 + self.phi[2] * (w.mean() if w.size else 0.0)
        return a[-24:]

    def pronosticar(self, s, t0, horas, buf, n=300, rng=None, met_obs=False):
        """Conjunto de `n` trayectorias de PM2.5 (µg/m³) para las `horas` siguientes a t0, desde el estado `buf`."""
        rng = rng or np.random.default_rng(0)
        idx = pd.date_range(t0 + H, periods=horas, freq="h")
        fut = s.reindex(idx)
        fut["hora"] = idx.hour
        dia = idx.normalize()
        fut["tipo"] = np.where(dia.isin(FESTIVOS_2017) | (idx.dayofweek == 6), 2, np.where(idx.dayofweek == 5, 1, 0))
        c = self._c(fut).values
        if not self.con_met:
            m = np.zeros(horas)
        elif met_obs:
            m = self._metz(fut) @ self.beta
        else:
            m = ((self.met_clim.loc[fut.hora].values - self.mu_met.values) / self.sd_met.values) @ self.beta
        W = np.tile(np.asarray(buf, float), (n, 1))          # ventana de 24 h por miembro
        out = np.empty((n, horas))
        eps = rng.choice(self.resid, size=(n, horas))
        for k in range(horas):
            a = self.phi[0] * W[:, -1] + self.phi[1] * W[:, -2] + self.phi[2] * W.mean(axis=1) + eps[:, k]
            out[:, k] = np.expm1(c[k] + m[k] + a)
            W = np.c_[W[:, 1:], a]
        return idx, np.clip(out, 0, None)


def contingencia(pm, idx, fondo, r, horas=(6, 20)):
    """Escenario hipotético: reduce en r la parte de PM2.5 por encima del fondo en horas de tráfico de días laborales."""
    h = idx.hour.values; lab = idx.dayofweek.values < 5
    mask = (h >= horas[0]) & (h < horas[1]) & lab
    out = pm.copy()
    out[:, mask] = fondo + (1 - r) * np.clip(pm[:, mask] - fondo, 0, None)
    return out
