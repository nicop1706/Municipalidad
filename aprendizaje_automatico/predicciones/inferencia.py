"""Inferencia de los modelos de trámites: tiempo estimado, riesgo de retraso, prioridad sugerida y anomalías."""
from __future__ import annotations

import json
import threading
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from configuracion import DIRECTORIO_MODELOS
from entrenamiento.entrenar_tramites import CARACT_ANOMALIA, CARACT_PRIORIDAD, CARACT_RETRASO, CARACT_TIEMPO
from predicciones.politica_prioridad import ORDEN, aplicar_piso, componentes, piso_por_reglas
from seleccion_curriculos.similitud import similitud_textos

ETIQUETAS_COMPONENTES = {
    "urgencia": "plazo restante",
    "riesgo": "riesgo de retraso",
    "complejidad": "complejidad",
    "carga": "carga de trabajo del área",
    "antiguedad": "antigüedad del trámite",
}


class ModelosNoEntrenados(RuntimeError):
    pass


class RepositorioModelos:
    """Carga perezosa y segura entre hilos de los modelos serializados con joblib."""

    def __init__(self, directorio: Path | None = None):
        self.directorio = Path(directorio or DIRECTORIO_MODELOS)
        self._bloqueo = threading.Lock()
        self._cache: dict | None = None

    def recargar(self) -> None:
        with self._bloqueo:
            self._cache = None

    def cargar(self) -> dict:
        with self._bloqueo:
            if self._cache is None:
                meta = self.directorio / "metadatos.json"
                if not meta.exists():
                    raise ModelosNoEntrenados("Los modelos aún no fueron entrenados. Ejecute el entrenamiento primero.")
                modelos = {n: joblib.load(self.directorio / f"{n}.joblib") for n in ["tiempo_atencion", "riesgo_retraso", "prioridad", "anomalias"]}
                self._cache = {"modelos": modelos, "meta": json.loads(meta.read_text(encoding="utf-8"))}
            return self._cache

    def metadatos(self) -> dict | None:
        meta = self.directorio / "metadatos.json"
        return json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else None


repositorio = RepositorioModelos()


def _numero(valor, defecto: float) -> float:
    try:
        if valor is None or (isinstance(valor, float) and np.isnan(valor)):
            return defecto
        return float(valor)
    except (TypeError, ValueError):
        return defecto


def _fila(t: dict, promedios: dict) -> dict:
    historial = t.get("historial_categoria_dias")
    if historial is None:
        historial = promedios.get(str(int(_numero(t.get("categoria_id"), 0))), np.nan)
    return {
        "tramite_id": t["tramite_id"],
        "categoria_id": _numero(t.get("categoria_id"), 0),
        "area_id": _numero(t.get("area_id"), 0),
        "complejidad": _numero(t.get("complejidad"), 2),
        "num_documentos": _numero(t.get("num_documentos"), 0),
        "carga_area": _numero(t.get("carga_area"), 0),
        "historial_categoria_dias": _numero(historial, np.nan),
        "plazo_total_dias": max(_numero(t.get("plazo_total_dias"), 15), 1.0),
        "antiguedad_dias": max(_numero(t.get("antiguedad_dias"), 0), 0.0),
        "dias_restantes": _numero(t.get("dias_restantes"), 0),
    }


def _duplicados(t: dict) -> list[str]:
    motivos = []
    textos = [v for v in (t.get("vecinos") or []) if v.get("texto")]
    if not textos:
        return motivos
    similitudes = similitud_textos(t.get("texto", ""), [v["texto"] for v in textos])
    for v, s in zip(textos, similitudes):
        if s >= 0.85:
            motivos.append(f"Posible duplicado del trámite #{v['id']} (mismo ciudadano y categoría, texto {round(s * 100)}% similar, en ±15 días)")
    return motivos


def predecir_lote(tramites: list[dict]) -> dict:
    cache = repositorio.cargar()
    m, meta = cache["modelos"], cache["meta"]
    promedios = meta.get("promedio_dias_por_categoria", {})
    filas = pd.DataFrame([_fila(t, promedios) for t in tramites])
    if filas.empty:
        return {"predicciones": [], "modelo": meta}

    dias = np.clip(m["tiempo_atencion"].predict(filas[CARACT_TIEMPO]), 0.5, None)
    filas["dias_estimados"] = dias
    restante_estimado = np.maximum(0.0, dias - filas["antiguedad_dias"])
    filas["holgura_estimada"] = filas["dias_restantes"] - restante_estimado
    clases = list(m["riesgo_retraso"].classes_)
    proba = m["riesgo_retraso"].predict_proba(filas[CARACT_RETRASO])
    riesgo = proba[:, clases.index(1)] if 1 in clases else np.zeros(len(filas))
    filas["riesgo_retraso"] = riesgo
    prioridad_modelo = m["prioridad"].predict(filas[CARACT_PRIORIDAD])
    ratio = {
        "ratio_plazo": filas["antiguedad_dias"] / filas["plazo_total_dias"],
        "ratio_estimado": filas["antiguedad_dias"] / np.maximum(dias, 1.0),
    }
    datos_anomalia = pd.DataFrame({**ratio, "num_documentos": filas["num_documentos"], "complejidad": filas["complejidad"], "carga_area": filas["carga_area"], "plazo_total_dias": filas["plazo_total_dias"]})
    puntaje_anomalia = m["anomalias"].decision_function(datos_anomalia[CARACT_ANOMALIA])

    salida = []
    for i, t in enumerate(tramites):
        fila = filas.iloc[i]
        vencido = fila["dias_restantes"] < 0
        piso = piso_por_reglas(float(fila["dias_restantes"]), float(fila["riesgo_retraso"]))
        prioridad = aplicar_piso(str(prioridad_modelo[i]), piso)
        comp = componentes(float(fila["dias_restantes"]), float(fila["plazo_total_dias"]), float(fila["antiguedad_dias"]), float(fila["complejidad"]), float(fila["carga_area"]), float(fila["riesgo_retraso"]))
        factores = sorted(comp.items(), key=lambda p: -p[1])[:3]
        motivos = []
        # Anomalías: (1) retraso inusual en trámites abiertos, (2) duplicados, (3) valores fuera de rango
        # El retraso inusual exige DOS condiciones: ser atípico para el modelo (IsolationForest) y superar el doble de lo
        # estimado. Estar vencido, por sí solo, no es una anomalía: ya se refleja en "retrasados" y en la prioridad.
        if t.get("estado") != "finalizado" and puntaje_anomalia[i] < 0 and ratio["ratio_estimado"].iloc[i] > 2.0 and fila["antiguedad_dias"] > fila["plazo_total_dias"]:
            motivos.append(f"Retraso inusual: lleva {fila['antiguedad_dias']:.0f} días, más del doble de los {dias[i]:.0f} estimados")
        if t.get("estado") == "finalizado" and t.get("duracion_real_dias") is not None:
            if puntaje_anomalia[i] < 0 and t["duracion_real_dias"] > 2 * dias[i]:
                motivos.append(f"Duración anormal: tardó {t['duracion_real_dias']:.0f} días frente a {dias[i]:.0f} esperados")
        motivos.extend(_duplicados(t))
        if fila["num_documentos"] == 0 and t.get("estado") not in ("registrado",):
            motivos.append("Registro sospechoso: el trámite avanzó de estado sin documentos adjuntos")
        salida.append(
            {
                "tramite_id": t["tramite_id"],
                "dias_estimados": round(float(dias[i]), 1),
                "riesgo_retraso": round(float(riesgo[i]), 3),
                "prioridad_sugerida": prioridad,
                "es_anomalia": bool(motivos),
                "motivos_anomalia": motivos,
                "explicacion": {
                    "factores_principales": [{"factor": ETIQUETAS_COMPONENTES[k], "peso_normalizado": round(float(v), 2)} for k, v in factores],
                    "vencido": bool(vencido),
                    "nota": "Sugerencia automática de apoyo. La decisión final la toma el personal autorizado.",
                },
            }
        )
    return {"predicciones": salida, "modelo": {"version": meta["version"], "origen_datos": meta["origen_datos"], "filas": meta["filas"], "advertencias": meta.get("advertencias", [])}}
