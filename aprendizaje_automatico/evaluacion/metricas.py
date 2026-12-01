"""Métricas de evaluación de los modelos de trámites."""
from __future__ import annotations

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)


def _r(valor: float, decimales: int = 4) -> float:
    return float(round(float(valor), decimales))


def metricas_regresion(real, predicho, linea_base) -> dict:
    real, predicho, linea_base = map(np.asarray, (real, predicho, linea_base))
    return {
        "mae_dias": _r(mean_absolute_error(real, predicho)),
        "rmse_dias": _r(np.sqrt(mean_squared_error(real, predicho))),
        "r2": _r(r2_score(real, predicho)),
        "mae_linea_base_media_por_categoria": _r(mean_absolute_error(real, linea_base)),
        "mejora_vs_linea_base_pct": _r(100 * (1 - mean_absolute_error(real, predicho) / max(mean_absolute_error(real, linea_base), 1e-9)), 2),
    }


def metricas_clasificacion_binaria(real, probabilidad, umbral: float = 0.5) -> dict:
    real = np.asarray(real)
    probabilidad = np.asarray(probabilidad)
    predicho = (probabilidad >= umbral).astype(int)
    resultado = {
        "exactitud": _r(accuracy_score(real, predicho)),
        "precision": _r(precision_score(real, predicho, zero_division=0)),
        "exhaustividad": _r(recall_score(real, predicho, zero_division=0)),
        "f1": _r(f1_score(real, predicho, zero_division=0)),
        "brier": _r(brier_score_loss(real, probabilidad)),
        "tasa_positivos": _r(real.mean()),
    }
    if len(np.unique(real)) == 2:
        resultado["auc_roc"] = _r(roc_auc_score(real, probabilidad))
    return resultado


def metricas_multiclase(real, predicho, etiquetas: list[str]) -> dict:
    return {
        "exactitud": _r(accuracy_score(real, predicho)),
        "f1_macro": _r(f1_score(real, predicho, average="macro", labels=etiquetas, zero_division=0)),
        "matriz_confusion": {"etiquetas": etiquetas, "valores": confusion_matrix(real, predicho, labels=etiquetas).tolist()},
    }


def metricas_anomalias(real_inyectado, es_anomalia) -> dict:
    real = np.asarray(real_inyectado).astype(int)
    pred = np.asarray(es_anomalia).astype(int)
    return {
        "precision": _r(precision_score(real, pred, zero_division=0)),
        "exhaustividad": _r(recall_score(real, pred, zero_division=0)),
        "f1": _r(f1_score(real, pred, zero_division=0)),
        "anomalias_reales": int(real.sum()),
        "anomalias_detectadas": int(pred.sum()),
    }
