"""API FastAPI del motor de Machine Learning de Municipalidad de Yau (uso interno: solo el backend debe consumirla)."""
from __future__ import annotations

import hmac
import threading
from typing import Any

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

import configuracion
from entrenamiento.entrenar_tramites import entrenar
from predicciones.inferencia import ModelosNoEntrenados, predecir_lote, repositorio
from procesamiento_documental.clasificador_documentos import clasificar
from procesamiento_documental.extraccion_texto import ErrorExtraccion, extraer_texto, ocr_disponible
from seleccion_curriculos.evaluador import comparar_curriculos, evaluar
from seleccion_curriculos.extraccion_curriculo import extraer_datos

TAMANO_MAXIMO = 12 * 1024 * 1024
_bloqueo_entrenamiento = threading.Lock()

app = FastAPI(title="Municipalidad de Yau - Motor de Machine Learning", version="1.0.0", description="Servicios internos de predicción de trámites, procesamiento documental y selección de currículos.")


def verificar_clave(x_clave_interna: str | None = Header(default=None)) -> None:
    """Si ML_CLAVE_INTERNA está definida, exige la clave en la cabecera x-clave-interna."""
    if configuracion.CLAVE_INTERNA and not hmac.compare_digest(x_clave_interna or "", configuracion.CLAVE_INTERNA):
        raise HTTPException(status_code=401, detail="Clave interna inválida")


class CarpetaTramite(BaseModel):
    tramite_id: int
    categoria_id: float | None = None
    area_id: float | None = None
    ciudadano_id: int | None = None
    complejidad: float | None = 2
    num_documentos: float | None = 0
    carga_area: float | None = 0
    historial_categoria_dias: float | None = None
    antiguedad_dias: float | None = 0
    dias_restantes: float | None = 0
    plazo_total_dias: float | None = 15
    observaciones_previas: int | None = 0
    estado: str | None = None
    texto: str | None = ""
    vecinos: list[dict[str, Any]] = Field(default_factory=list)
    duracion_real_dias: float | None = None


class SolicitudLote(BaseModel):
    tramites: list[CarpetaTramite] = Field(max_length=500)


class SolicitudEvaluacion(BaseModel):
    texto: str = Field(min_length=20)
    convocatoria: dict[str, Any]


class CurriculoComparable(BaseModel):
    id: int
    nombre: str | None = None
    texto: str


class SolicitudSimilitud(BaseModel):
    curriculos: list[CurriculoComparable] = Field(max_length=300)
    umbral: float = 0.6


class SolicitudClasificacion(BaseModel):
    texto: str


@app.get("/salud")
def salud():
    metadatos = repositorio.metadatos()
    return {"estado": "operativo", "ocr_disponible": ocr_disponible(), "modelos_entrenados": metadatos is not None, "version_modelos": metadatos["version"] if metadatos else None}


@app.get("/modelos", dependencies=[Depends(verificar_clave)])
def modelos():
    metadatos = repositorio.metadatos()
    if not metadatos:
        return {"entrenados": False, "mensaje": "Los modelos aún no fueron entrenados."}
    return {"entrenados": True, **metadatos}


@app.post("/entrenar/tramites", dependencies=[Depends(verificar_clave)])
def entrenar_tramites(forzar_sintetico: bool = False):
    if not _bloqueo_entrenamiento.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Ya hay un entrenamiento en curso")
    try:
        resultado = entrenar(forzar_sintetico=forzar_sintetico)
        repositorio.recargar()
        return resultado
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Falló el entrenamiento: {error}") from error
    finally:
        _bloqueo_entrenamiento.release()


@app.post("/predecir/lote", dependencies=[Depends(verificar_clave)])
def predecir(solicitud: SolicitudLote):
    try:
        return predecir_lote([t.model_dump() for t in solicitud.tramites])
    except ModelosNoEntrenados as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


async def _leer(archivo: UploadFile) -> bytes:
    contenido = await archivo.read(TAMANO_MAXIMO + 1)
    if len(contenido) > TAMANO_MAXIMO:
        raise HTTPException(status_code=413, detail="El archivo supera el tamaño máximo permitido")
    if not contenido:
        raise HTTPException(status_code=400, detail="El archivo está vacío")
    return contenido


@app.post("/documentos/procesar", dependencies=[Depends(verificar_clave)])
async def procesar_documento(archivo: UploadFile = File(...)):
    contenido = await _leer(archivo)
    try:
        r = extraer_texto(contenido)
    except ErrorExtraccion as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return {**r, "clasificacion": clasificar(r["texto"])}


@app.post("/curriculos/procesar", dependencies=[Depends(verificar_clave)])
async def procesar_curriculo(archivo: UploadFile = File(...)):
    contenido = await _leer(archivo)
    try:
        r = extraer_texto(contenido)
    except ErrorExtraccion as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if r["tipo"] not in ("pdf", "docx"):
        raise HTTPException(status_code=422, detail="Los currículos deben ser PDF o DOCX")
    if len(r["texto"]) < 30:
        r["advertencia"] = r["advertencia"] or "Se extrajo muy poco texto; el currículo podría estar vacío o ser ilegible."
    return {**r, "datos_extraidos": extraer_datos(r["texto"])}


@app.post("/documentos/clasificar", dependencies=[Depends(verificar_clave)])
def clasificar_texto(solicitud: SolicitudClasificacion):
    return clasificar(solicitud.texto)


@app.post("/seleccion/evaluar", dependencies=[Depends(verificar_clave)])
def evaluar_curriculo(solicitud: SolicitudEvaluacion):
    return evaluar(solicitud.texto, solicitud.convocatoria)


@app.post("/seleccion/similitud", dependencies=[Depends(verificar_clave)])
def similitud(solicitud: SolicitudSimilitud):
    return comparar_curriculos([c.model_dump() for c in solicitud.curriculos], solicitud.umbral)
