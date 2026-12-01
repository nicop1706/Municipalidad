"""Acceso de solo lectura a MySQL para construir el historial de entrenamiento."""
from __future__ import annotations

import numpy as np
import pandas as pd
from sqlalchemy import create_engine, text

from configuracion import url_base_datos
from entrenamiento.datos_sinteticos import _promedio_previo

_motor = None


def obtener_motor():
    global _motor
    if _motor is None:
        _motor = create_engine(url_base_datos(), pool_pre_ping=True, pool_recycle=1800)
    return _motor


def cargar_historico() -> pd.DataFrame:
    """Trámites finalizados con las características usadas por los modelos (incluye es_sintetico)."""
    motor = obtener_motor()
    finalizados = pd.read_sql(
        text(
            """SELECT t.id AS tramite_id, t.categoria_id, t.area_id, t.complejidad, t.es_sintetico,
                      t.fecha_registro, t.fecha_limite, t.fecha_finalizacion,
                      (SELECT COUNT(*) FROM documentos d WHERE d.tramite_id = t.id) AS num_documentos
                 FROM tramites t
                WHERE t.estado = 'finalizado' AND t.anulado = 0 AND t.fecha_finalizacion IS NOT NULL"""
        ),
        motor,
        parse_dates=["fecha_registro", "fecha_finalizacion", "fecha_limite"],
    )
    if finalizados.empty:
        return finalizados
    todos = pd.read_sql(
        text("SELECT id, area_id, fecha_registro, fecha_finalizacion FROM tramites WHERE anulado = 0"),
        motor,
        parse_dates=["fecha_registro", "fecha_finalizacion"],
    )
    # Carga del área: trámites de la misma área ya registrados y aún no finalizados al momento del registro.
    cargas = []
    for _, fila in finalizados.iterrows():
        misma = todos[(todos["area_id"] == fila["area_id"]) & (todos["id"] != fila["tramite_id"]) & (todos["fecha_registro"] <= fila["fecha_registro"])]
        abiertos = misma[misma["fecha_finalizacion"].isna() | (misma["fecha_finalizacion"] > fila["fecha_registro"])]
        cargas.append(len(abiertos))
    finalizados["carga_area"] = cargas
    limite_fin_dia = finalizados["fecha_limite"] + pd.Timedelta(hours=23, minutes=59)
    finalizados["plazo_total_dias"] = (limite_fin_dia - finalizados["fecha_registro"]).dt.total_seconds() / 86400.0
    finalizados["duracion_real_dias"] = (finalizados["fecha_finalizacion"] - finalizados["fecha_registro"]).dt.total_seconds() / 86400.0
    finalizados = finalizados[(finalizados["duracion_real_dias"] > 0) & (finalizados["plazo_total_dias"] > 0)].copy()
    finalizados["tarde"] = (finalizados["fecha_finalizacion"] > limite_fin_dia).astype(int)
    finalizados = finalizados.sort_values("fecha_registro").reset_index(drop=True)
    finalizados["historial_categoria_dias"] = _promedio_previo(finalizados)
    for columna in ["complejidad", "num_documentos", "carga_area", "categoria_id", "area_id"]:
        finalizados[columna] = pd.to_numeric(finalizados[columna]).astype(float)
    return finalizados


def probar_conexion() -> bool:
    try:
        with obtener_motor().connect() as conexion:
            conexion.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
