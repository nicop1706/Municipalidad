"""
Entrenamiento de los modelos de trámites.

  1. tiempo_atencion  - regresión: días que tardará un trámite (candidatos Ridge, RandomForest, GradientBoosting).
  2. riesgo_retraso   - clasificación binaria: probabilidad de finalizar fuera de plazo (etiqueta REAL: finalizó tarde).
  3. prioridad        - clasificación multiclase (baja/media/alta/crítica). Etiquetas derivadas de la política
                        institucional (ver predicciones/politica_prioridad.py), no de decisiones humanas históricas.
  4. anomalias        - IsolationForest sobre razones de duración/plazo/estimación + reglas de duplicados.

Ejecución manual dentro del contenedor:
    docker compose exec aprendizaje_automatico python -m entrenamiento.entrenar_tramites
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer, TransformedTargetRegressor
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import GradientBoostingRegressor, IsolationForest, RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold, KFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from configuracion import DIRECTORIO_MODELOS, MINIMO_FILAS_ENTRENAMIENTO, MINIMO_FILAS_REALES, SEMILLA  # noqa: E402
from entrenamiento.datos_sinteticos import generar_historico  # noqa: E402
from evaluacion.metricas import (  # noqa: E402
    metricas_anomalias,
    metricas_clasificacion_binaria,
    metricas_multiclase,
    metricas_regresion,
)
from predicciones.politica_prioridad import ORDEN, prioridad_por_politica  # noqa: E402

CARACT_TIEMPO = ["categoria_id", "area_id", "complejidad", "num_documentos", "carga_area", "historial_categoria_dias", "plazo_total_dias"]
CARACT_RETRASO = ["plazo_total_dias", "complejidad", "carga_area", "num_documentos", "antiguedad_dias", "dias_restantes", "dias_estimados", "holgura_estimada", "categoria_id"]
CARACT_PRIORIDAD = ["dias_restantes", "plazo_total_dias", "antiguedad_dias", "complejidad", "carga_area", "riesgo_retraso", "num_documentos"]
CARACT_ANOMALIA = ["ratio_plazo", "ratio_estimado", "num_documentos", "complejidad", "carga_area", "plazo_total_dias"]
FRACCIONES_VIDA = (0.0, 0.25, 0.5, 0.75)  # instantes de la vida del trámite usados para entrenar riesgo y prioridad


def _preprocesador_tiempo() -> ColumnTransformer:
    return ColumnTransformer(
        [
            ("cat", OneHotEncoder(handle_unknown="ignore"), ["categoria_id", "area_id"]),
            ("num", SimpleImputer(strategy="median"), ["complejidad", "num_documentos", "carga_area", "historial_categoria_dias", "plazo_total_dias"]),
        ]
    )


def _candidatos_regresion() -> dict[str, object]:
    return {
        "Ridge": Ridge(alpha=1.0),
        "RandomForestRegressor": RandomForestRegressor(n_estimators=200, min_samples_leaf=3, random_state=SEMILLA, n_jobs=-1),
        "GradientBoostingRegressor": GradientBoostingRegressor(n_estimators=250, max_depth=3, learning_rate=0.05, subsample=0.8, random_state=SEMILLA),
    }


def _linea_base_por_categoria(df: pd.DataFrame, k: int = 5) -> np.ndarray:
    """Predicción de referencia: media de duración por categoría, calculada fuera de la muestra (validación cruzada)."""
    base = np.zeros(len(df))
    for entrenamiento, prueba in KFold(k, shuffle=True, random_state=SEMILLA).split(df):
        medias = df.iloc[entrenamiento].groupby("categoria_id")["duracion_real_dias"].mean()
        global_ = df.iloc[entrenamiento]["duracion_real_dias"].mean()
        base[prueba] = df.iloc[prueba]["categoria_id"].map(medias).fillna(global_).to_numpy()
    return base


def entrenar_tiempo(df: pd.DataFrame) -> tuple[Pipeline, dict, np.ndarray]:
    X, y = df[CARACT_TIEMPO], df["duracion_real_dias"]
    validacion = KFold(5, shuffle=True, random_state=SEMILLA)
    resultados = {}
    oof_por_modelo = {}
    for nombre, estimador in _candidatos_regresion().items():
        pipe = Pipeline([("prep", _preprocesador_tiempo()), ("modelo", TransformedTargetRegressor(regressor=estimador, func=np.log1p, inverse_func=np.expm1))])
        oof = cross_val_predict(pipe, X, y, cv=validacion)
        resultados[nombre] = float(np.mean(np.abs(oof - y)))
        oof_por_modelo[nombre] = oof
    mejor = min(resultados, key=resultados.get)
    oof = oof_por_modelo[mejor]
    metricas = metricas_regresion(y, oof, _linea_base_por_categoria(df))
    metricas["mae_por_candidato"] = {k: round(v, 4) for k, v in resultados.items()}
    metricas["validacion"] = "validación cruzada de 5 particiones (predicciones fuera de muestra)"
    final = Pipeline([("prep", _preprocesador_tiempo()), ("modelo", TransformedTargetRegressor(regressor=_candidatos_regresion()[mejor], func=np.log1p, inverse_func=np.expm1))])
    final.fit(X, y)
    return final, {"algoritmo": mejor, "metricas": metricas}, oof


def _instantaneas(df: pd.DataFrame, dias_estimados_oof: np.ndarray) -> pd.DataFrame:
    """Expande cada trámite en varios instantes de su vida (antes de finalizar) para entrenar riesgo y prioridad."""
    base = df.copy()
    base["dias_estimados"] = dias_estimados_oof
    partes = []
    for u in FRACCIONES_VIDA:
        parte = base.copy()
        parte["antiguedad_dias"] = u * parte["duracion_real_dias"]
        parte["dias_restantes"] = parte["plazo_total_dias"] - parte["antiguedad_dias"]
        parte["holgura_estimada"] = parte["dias_restantes"] - np.maximum(0.0, parte["dias_estimados"] - parte["antiguedad_dias"])
        partes.append(parte)
    return pd.concat(partes, ignore_index=True)


def entrenar_retraso(snap: pd.DataFrame, advertencias: list[str]) -> tuple[object, dict, np.ndarray]:
    X, y, grupos = snap[CARACT_RETRASO], snap["tarde"], snap["tramite_id"]
    if y.nunique() < 2:
        advertencias.append("Todos los trámites históricos terminaron en el mismo estado respecto al plazo; el riesgo de retraso es constante.")
        modelo = DummyClassifier(strategy="prior").fit(X, y)
        probabilidad = np.full(len(snap), float(y.mean()))
        return modelo, {"algoritmo": "DummyClassifier", "metricas": metricas_clasificacion_binaria(y, probabilidad)}, probabilidad
    # Sin class_weight: el reponderado infla las probabilidades de la clase minoritaria (se verificó que sobreestima el
    # riesgo). Como el valor se muestra como "riesgo de retraso", debe estar calibrado (Brier menor, misma AUC).
    modelo = RandomForestClassifier(n_estimators=250, min_samples_leaf=5, random_state=SEMILLA, n_jobs=-1)
    n_grupos = min(5, grupos.nunique())
    oof = cross_val_predict(modelo, X, y, cv=GroupKFold(n_grupos), groups=grupos, method="predict_proba")[:, 1]
    metricas = metricas_clasificacion_binaria(y, oof)
    metricas["validacion"] = "validación cruzada agrupada por trámite (sin fuga entre instantes del mismo trámite)"
    modelo.fit(X, y)
    return modelo, {"algoritmo": "RandomForestClassifier", "metricas": metricas}, oof


def entrenar_prioridad(snap: pd.DataFrame, riesgo_oof: np.ndarray) -> tuple[object, dict]:
    snap = snap.copy()
    snap["riesgo_retraso"] = riesgo_oof
    snap["etiqueta"] = [
        prioridad_por_politica(r.dias_restantes, r.plazo_total_dias, r.antiguedad_dias, r.complejidad, r.carga_area, r.riesgo_retraso) for r in snap.itertuples()
    ]
    X, y, grupos = snap[CARACT_PRIORIDAD], snap["etiqueta"], snap["tramite_id"]
    modelo = RandomForestClassifier(n_estimators=200, min_samples_leaf=3, class_weight="balanced", random_state=SEMILLA, n_jobs=-1)
    if y.nunique() < 2:
        modelo = DummyClassifier(strategy="most_frequent")
        modelo.fit(X, y)
        return modelo, {"algoritmo": "DummyClassifier", "metricas": {"nota": "una sola clase en los datos"}}
    oof = cross_val_predict(modelo, X, y, cv=GroupKFold(min(5, grupos.nunique())), groups=grupos)
    metricas = metricas_multiclase(y, oof, ORDEN)
    metricas["distribucion_etiquetas"] = y.value_counts().to_dict()
    metricas["origen_etiquetas"] = "politica_institucional"
    metricas["interpretacion"] = "Mide cuán fielmente el clasificador reproduce la política de priorización; no mide acierto frente a decisiones humanas."
    modelo.fit(X, y)
    return modelo, {"algoritmo": "RandomForestClassifier", "metricas": metricas}


def entrenar_anomalias(df: pd.DataFrame, dias_estimados_oof: np.ndarray) -> tuple[Pipeline, dict]:
    datos = pd.DataFrame(
        {
            "ratio_plazo": df["duracion_real_dias"] / df["plazo_total_dias"],
            "ratio_estimado": df["duracion_real_dias"] / np.maximum(dias_estimados_oof, 1.0),
            "num_documentos": df["num_documentos"],
            "complejidad": df["complejidad"],
            "carga_area": df["carga_area"],
            "plazo_total_dias": df["plazo_total_dias"],
        }
    )
    contaminacion = 0.03
    pipe = Pipeline([("escala", StandardScaler()), ("bosque", IsolationForest(n_estimators=200, contamination=contaminacion, random_state=SEMILLA))])
    pipe.fit(datos[CARACT_ANOMALIA])
    marcadas = pipe.predict(datos[CARACT_ANOMALIA]) == -1
    metricas = {"contaminacion_esperada": contaminacion, "tasa_anomalias_entrenamiento": round(float(marcadas.mean()), 4)}
    if "anomalia_inyectada" in df.columns:
        metricas.update(metricas_anomalias(df["anomalia_inyectada"], marcadas))
        metricas["evaluacion"] = "contra anomalías inyectadas en datos sintéticos"
    else:
        metricas["nota"] = "No existen etiquetas de anomalías reales; no se calculan precisión ni exhaustividad."
    return pipe, {"algoritmo": "IsolationForest", "metricas": metricas}


def obtener_datos(forzar_sintetico: bool) -> tuple[pd.DataFrame, str, list[str]]:
    advertencias: list[str] = []
    if forzar_sintetico:
        advertencias.append("Se entrenó con un historial sintético generado automáticamente (modo forzado).")
        return generar_historico(400, SEMILLA), "sintetico_demostracion", advertencias
    try:
        from base_datos import cargar_historico

        df = cargar_historico()
    except Exception as error:  # base de datos no disponible o sin tablas
        advertencias.append(f"No se pudo leer el historial de MySQL ({type(error).__name__}); se usó un historial sintético.")
        return generar_historico(400, SEMILLA), "sintetico_demostracion", advertencias
    reales = df[df["es_sintetico"] == 0] if len(df) else df
    if len(reales) >= MINIMO_FILAS_REALES:
        return reales.reset_index(drop=True), "historico_real", advertencias
    if len(df) >= MINIMO_FILAS_ENTRENAMIENTO:
        advertencias.append(
            f"Solo hay {len(reales)} trámites finalizados reales (mínimo {MINIMO_FILAS_REALES}); se incluyeron {len(df) - len(reales)} registros sintéticos. "
            "Los modelos son de demostración."
        )
        return df.reset_index(drop=True), "sintetico_demostracion", advertencias
    advertencias.append(f"El historial en MySQL tiene solo {len(df)} trámites finalizados; se usó un historial sintético.")
    return generar_historico(400, SEMILLA), "sintetico_demostracion", advertencias


def entrenar(forzar_sintetico: bool = False, directorio: Path | None = None) -> dict:
    directorio = Path(directorio or DIRECTORIO_MODELOS)
    directorio.mkdir(parents=True, exist_ok=True)
    df, origen, advertencias = obtener_datos(forzar_sintetico)
    version = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")

    modelo_tiempo, info_tiempo, estimado_oof = entrenar_tiempo(df)
    snap = _instantaneas(df, estimado_oof)
    # El OOF de estimaciones se repite por cada fracción de vida
    modelo_retraso, info_retraso, riesgo_oof = entrenar_retraso(snap, advertencias)
    modelo_prioridad, info_prioridad = entrenar_prioridad(snap, riesgo_oof)
    modelo_anomalias, info_anomalias = entrenar_anomalias(df, estimado_oof)

    # Promedio histórico por categoría para usar en la inferencia cuando el backend no lo envía
    promedios = df.groupby("categoria_id")["duracion_real_dias"].mean().round(3).to_dict()
    artefactos = {
        "tiempo_atencion": (modelo_tiempo, info_tiempo),
        "riesgo_retraso": (modelo_retraso, info_retraso),
        "prioridad": (modelo_prioridad, info_prioridad),
        "anomalias": (modelo_anomalias, info_anomalias),
    }
    for nombre, (modelo, _) in artefactos.items():
        joblib.dump(modelo, directorio / f"{nombre}.joblib")
    importancias = {}
    try:
        regresor = modelo_tiempo.named_steps["modelo"].regressor_
        nombres = modelo_tiempo.named_steps["prep"].get_feature_names_out()
        if hasattr(regresor, "feature_importances_"):
            importancias = dict(sorted(zip(nombres, map(float, regresor.feature_importances_)), key=lambda p: -p[1])[:10])
        elif hasattr(regresor, "coef_"):
            importancias = dict(sorted(zip(nombres, map(float, np.abs(regresor.coef_))), key=lambda p: -p[1])[:10])
    except Exception:
        pass
    metadatos = {
        "version": version,
        "entrenado_en": datetime.now(timezone.utc).isoformat(),
        "origen_datos": origen,
        "filas": int(len(df)),
        "advertencias": advertencias,
        "promedio_dias_por_categoria": {str(int(k)): v for k, v in promedios.items()},
        "importancias_tiempo": importancias,
        "modelos": {n: {"algoritmo": i["algoritmo"], "metricas": i["metricas"]} for n, (_, i) in artefactos.items()},
    }
    (directorio / "metadatos.json").write_text(json.dumps(metadatos, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    return {
        "origen_datos": origen,
        "filas": int(len(df)),
        "version": version,
        "advertencias": advertencias,
        "modelos": [{"nombre": n, "version": version, "algoritmo": i["algoritmo"], "metricas": i["metricas"]} for n, (_, i) in artefactos.items()],
    }


if __name__ == "__main__":
    resultado = entrenar(forzar_sintetico="--sintetico" in sys.argv)
    print(json.dumps(resultado, ensure_ascii=False, indent=2, default=str))
