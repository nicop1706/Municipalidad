"""
Política institucional de priorización (transparente y auditable).

La prioridad de un trámite se deriva de cuatro señales normalizadas. Esta política es la referencia con la que se
entrena el clasificador de prioridad: las etiquetas provienen de ESTA política y no de decisiones humanas históricas.
El personal autorizado puede modificar siempre la prioridad (con justificación); la recomendación no sustituye
la decisión administrativa.
"""
from __future__ import annotations

PESOS = {"urgencia": 0.35, "riesgo": 0.30, "complejidad": 0.15, "carga": 0.10, "antiguedad": 0.10}
UMBRALES = {"media": 0.30, "alta": 0.50, "critica": 0.70}
ORDEN = ["baja", "media", "alta", "critica"]
CAPACIDAD_REFERENCIA_CARGA = 40.0  # trámites abiertos en el área a partir de los cuales la carga se considera máxima


def componentes(dias_restantes: float, plazo_total_dias: float, antiguedad_dias: float, complejidad: float, carga_area: float, riesgo: float) -> dict[str, float]:
    plazo = max(plazo_total_dias, 1.0)
    urgencia = 1.0 if dias_restantes <= 0 else min(1.0, max(0.0, 1.0 - dias_restantes / plazo))
    return {
        "urgencia": urgencia,
        "riesgo": min(1.0, max(0.0, riesgo)),
        "complejidad": (min(5.0, max(1.0, complejidad)) - 1.0) / 4.0,
        "carga": min(1.0, max(0.0, carga_area / CAPACIDAD_REFERENCIA_CARGA)),
        "antiguedad": min(1.0, max(0.0, antiguedad_dias / plazo)),
    }


def puntaje(comp: dict[str, float]) -> float:
    return sum(PESOS[k] * comp[k] for k in PESOS)


def clasificar_puntaje(valor: float) -> str:
    if valor >= UMBRALES["critica"]:
        return "critica"
    if valor >= UMBRALES["alta"]:
        return "alta"
    if valor >= UMBRALES["media"]:
        return "media"
    return "baja"


def piso_por_reglas(dias_restantes: float, riesgo: float) -> str:
    """Reglas duras: un trámite vencido nunca puede quedar por debajo de 'alta'; vencido con alto riesgo es 'crítica'."""
    if dias_restantes < 0:
        return "critica" if riesgo >= 0.6 else "alta"
    return "baja"


def aplicar_piso(prioridad: str, piso: str) -> str:
    return ORDEN[max(ORDEN.index(prioridad), ORDEN.index(piso))]


def prioridad_por_politica(dias_restantes: float, plazo_total_dias: float, antiguedad_dias: float, complejidad: float, carga_area: float, riesgo: float) -> str:
    comp = componentes(dias_restantes, plazo_total_dias, antiguedad_dias, complejidad, carga_area, riesgo)
    return aplicar_piso(clasificar_puntaje(puntaje(comp)), piso_por_reglas(dias_restantes, riesgo))
