"""
Generador de historial SINTÉTICO de trámites.

Se usa únicamente para (a) demostración cuando aún no existe historial real suficiente y (b) pruebas automáticas.
Los modelos entrenados con estos datos se registran con origen "sintetico_demostracion" y NO deben presentarse como
modelos entrenados con información real de la entidad.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

CATEGORIAS_BASE = [
    # (categoria_id, area_id, plazo_dias, complejidad_base, documentos_requeridos)
    (1, 8, 10, 1, 1), (2, 4, 5, 1, 2), (3, 4, 15, 3, 3), (4, 5, 15, 3, 4), (5, 5, 20, 2, 3),
    (6, 3, 30, 5, 6), (7, 3, 25, 4, 5), (8, 2, 5, 1, 1), (9, 2, 20, 4, 4), (10, 6, 12, 2, 3), (11, 1, 10, 2, 1),
]


def generar_historico(n: int = 400, semilla: int = 2026, proporcion_anomalias: float = 0.03) -> pd.DataFrame:
    """Genera n trámites finalizados con la relación duración = f(categoría, complejidad, carga, documentos) + ruido."""
    rng = np.random.default_rng(semilla)
    inicio = pd.Timestamp("2025-01-01")
    registros = np.sort(rng.uniform(0, 330, size=n))
    filas: list[dict] = []
    for i, dia in enumerate(registros):
        cat_id, area_id, plazo, comp_base, docs_req = CATEGORIAS_BASE[rng.integers(0, len(CATEGORIAS_BASE))]
        complejidad = int(np.clip(comp_base + rng.integers(-1, 2), 1, 5))
        documentos = max(1, docs_req + int(rng.integers(-1, 3)))
        registro = inicio + pd.Timedelta(days=float(dia))
        carga = sum(1 for f in filas if f["area_id"] == area_id and f["fecha_finalizacion"] > registro)
        esperado = plazo * (0.3 + 0.1 * complejidad) * (1 + 0.04 * carga) * (1 + 0.03 * max(0, documentos - 2))
        es_anomalia = bool(rng.random() < proporcion_anomalias)
        duracion = max(1.0, esperado * float(np.exp(0.22 * rng.standard_normal())) * (rng.uniform(3, 4.5) if es_anomalia else 1.0))
        fin = registro + pd.Timedelta(days=duracion)
        filas.append(
            {
                "tramite_id": i + 1,
                "categoria_id": cat_id,
                "area_id": area_id,
                "complejidad": complejidad,
                "num_documentos": documentos,
                "carga_area": carga,
                "plazo_total_dias": float(plazo),
                "fecha_registro": registro,
                "fecha_finalizacion": fin,
                "duracion_real_dias": duracion,
                "anomalia_inyectada": es_anomalia,
            }
        )
    df = pd.DataFrame(filas)
    df["tarde"] = (df["duracion_real_dias"] > df["plazo_total_dias"]).astype(int)
    # Promedio histórico previo por categoría (solo trámites terminados antes del registro; evita fuga de información)
    df = df.sort_values("fecha_registro").reset_index(drop=True)
    df["historial_categoria_dias"] = _promedio_previo(df)
    return df


def _promedio_previo(df: pd.DataFrame) -> pd.Series:
    resultado = []
    for _, fila in df.iterrows():
        previos = df[(df["categoria_id"] == fila["categoria_id"]) & (df["fecha_finalizacion"] < fila["fecha_registro"])]
        resultado.append(float(previos["duracion_real_dias"].mean()) if len(previos) else np.nan)
    return pd.Series(resultado, index=df.index)
