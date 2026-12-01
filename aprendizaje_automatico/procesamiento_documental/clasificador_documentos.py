"""
Clasificación automática de documentos por palabras clave ponderadas (procesamiento de texto).

No es un modelo entrenado: se usa un diccionario de términos por tipo, de modo que es transparente y no necesita
datos de entrenamiento. Devuelve 'sin_clasificar' cuando la evidencia es insuficiente en lugar de adivinar.
"""
from __future__ import annotations

from seleccion_curriculos.similitud import normalizar

TERMINOS = {
    "solicitud": {"solicito": 3, "solicitud": 3, "sumilla": 3, "suplico": 2, "atentamente": 1, "senor alcalde": 3, "a usted": 1, "expongo": 2},
    "identidad": {"documento nacional de identidad": 4, "dni": 3, "carnet de extranjeria": 4, "pasaporte": 3, "reniec": 3, "fecha de nacimiento": 2, "estado civil": 1},
    "recibo_pago": {"recibo": 3, "boleta": 2, "comprobante de pago": 4, "pago": 1, "importe": 2, "total a pagar": 3, "cancelado": 2, "tesoreria": 2, "s/": 1},
    "plano": {"plano": 4, "escala": 2, "lamina": 3, "ubicacion": 1, "area techada": 3, "linderos": 3, "arquitectura": 2, "cota": 2},
    "contrato": {"contrato": 4, "clausula": 3, "las partes": 3, "arrendador": 3, "arrendatario": 3, "compraventa": 3, "vigencia": 1},
    "constancia": {"constancia": 4, "certifica": 3, "hace constar": 4, "certificado": 3, "se expide": 3},
    "informe": {"informe": 4, "conclusiones": 3, "recomendaciones": 2, "antecedentes": 2, "analisis": 1, "asunto": 1},
    "carta": {"carta": 3, "me dirijo": 3, "es grato": 2, "cordial saludo": 3, "reciba usted": 2},
}
UMBRAL_PUNTAJE = 4


def clasificar(texto: str) -> dict:
    t = f" {normalizar(texto)} "
    if len(t.strip()) < 20:
        return {"tipo": "sin_clasificar", "confianza": 0.0, "puntajes": {}}
    puntajes = {
        tipo: sum(peso * min(t.count(f" {termino} "), 3) for termino, peso in diccionario.items())  # tope de 3 apariciones por término
        for tipo, diccionario in TERMINOS.items()
    }
    ordenados = sorted(puntajes.items(), key=lambda p: -p[1])
    mejor, valor = ordenados[0]
    segundo = ordenados[1][1]
    if valor < UMBRAL_PUNTAJE:
        return {"tipo": "sin_clasificar", "confianza": 0.0, "puntajes": {k: v for k, v in puntajes.items() if v}}
    confianza = round(valor / (valor + segundo + 1e-9), 2) if segundo else 1.0
    return {"tipo": mejor, "confianza": confianza, "puntajes": {k: v for k, v in puntajes.items() if v}}
