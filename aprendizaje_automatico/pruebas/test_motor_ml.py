"""Pruebas del motor de ML. Ejecutar: python -m pytest pruebas -q"""
import io
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from entrenamiento.datos_sinteticos import generar_historico  # noqa: E402
from entrenamiento.entrenar_tramites import entrenar  # noqa: E402
from predicciones import inferencia  # noqa: E402
from predicciones.inferencia import RepositorioModelos  # noqa: E402
from predicciones.politica_prioridad import prioridad_por_politica  # noqa: E402
from procesamiento_documental.clasificador_documentos import clasificar  # noqa: E402
from procesamiento_documental.extraccion_texto import extraer_texto  # noqa: E402
from seleccion_curriculos.evaluador import comparar_curriculos, evaluar  # noqa: E402
from seleccion_curriculos.extraccion_curriculo import anios_experiencia, extraer_datos  # noqa: E402
from seleccion_curriculos.similitud import similitud_textos  # noqa: E402

CV_FUERTE = """CURRICULUM VITAE
FORMACIÓN ACADÉMICA
Bachiller en Administración de Empresas
EXPERIENCIA LABORAL
2019 - 2022: Asistente de Mesa de Partes
2023 - actualidad: Auxiliar administrativo
CONOCIMIENTOS Y HABILIDADES
- Microsoft Excel
- Atención al ciudadano
- Gestión documental
IDIOMAS
Inglés nivel intermedio"""
CV_DEBIL = """CURRICULUM VITAE
FORMACIÓN ACADÉMICA
Secundaria completa
EXPERIENCIA LABORAL
2025 - actualidad: Vendedor de tienda
CONOCIMIENTOS Y HABILIDADES
- Trabajo en equipo"""
CONVOCATORIA = {
    "puesto": "Asistente administrativo", "descripcion": "Atención al ciudadano y registro de documentos", "formacion_requerida": "Bachiller en Administración", "anios_experiencia_minimos": 2,
    "requisitos": [
        {"id": 1, "tipo": "formacion", "descripcion": "Bachiller o título técnico en Administración o carreras afines", "obligatorio": True, "peso": 3},
        {"id": 2, "tipo": "experiencia", "descripcion": "Experiencia mínima de 2 años en labores administrativas", "obligatorio": True, "peso": 3},
        {"id": 3, "tipo": "habilidad", "descripcion": "Atención al ciudadano", "obligatorio": True, "peso": 2},
        {"id": 4, "tipo": "conocimiento", "descripcion": "Microsoft Excel", "obligatorio": True, "peso": 2},
    ],
}


@pytest.fixture(scope="module")
def directorio_modelos(tmp_path_factory):
    d = tmp_path_factory.mktemp("modelos")
    entrenar(forzar_sintetico=True, directorio=d)
    return d


# --- Selección de currículos ---------------------------------------------------------------------------------------
def test_similitud_coseno_ordena_por_relevancia():
    s = similitud_textos("atención al ciudadano y gestión documental", ["gestión documental y atención al ciudadano en mesa de partes", "mecánica automotriz y soldadura"])
    assert s[0] > 0.3 and s[1] < 0.05 and s[0] > s[1]


def test_similitud_texto_vacio_no_falla():
    assert similitud_textos("", ["algo"]) == [0.0]
    assert similitud_textos("algo", []) == []


def test_anios_experiencia_une_rangos_sin_doble_conteo():
    assert anios_experiencia("2018 - 2022 Empresa A\n2020 - 2023 Empresa B") == 5.0
    assert anios_experiencia("Más de 8 años de experiencia") == 8.0
    assert anios_experiencia("Cursos: 2018 2019 2020") == 0.0


def test_extraccion_curriculo():
    d = extraer_datos(CV_FUERTE)
    assert d["nivel_formacion"] == "Bachiller"
    assert {"Microsoft Excel", "Atención al ciudadano", "Gestión documental"} <= set(d["habilidades"])
    assert d["anios_experiencia"] == 6.0
    assert any("Inglés" in i for i in d["idiomas"])


def test_evaluacion_discrimina_y_justifica():
    fuerte, debil = evaluar(CV_FUERTE, CONVOCATORIA), evaluar(CV_DEBIL, CONVOCATORIA)
    assert fuerte["porcentaje_coincidencia"] > 75 and not fuerte["requisitos_pendientes"]
    assert debil["porcentaje_coincidencia"] < 30
    assert any(p["obligatorio"] for p in debil["requisitos_pendientes"])
    assert "no es una probabilidad de contratación" in fuerte["justificacion"]


def test_requisito_obligatorio_incumplido_limita_porcentaje():
    cv = CV_FUERTE.replace("- Microsoft Excel\n", "")
    r = evaluar(cv, CONVOCATORIA)
    assert r["porcentaje_coincidencia"] <= 69.0
    assert any(p["descripcion"] == "Microsoft Excel" for p in r["requisitos_pendientes"])


def test_evaluacion_ignora_datos_personales():
    a = evaluar("Nombre: Juan Pérez, varón, 25 años, soltero\n" + CV_FUERTE, CONVOCATORIA)
    b = evaluar("Nombre: María Quispe, mujer, 58 años, casada\n" + CV_FUERTE, CONVOCATORIA)
    assert abs(a["porcentaje_coincidencia"] - b["porcentaje_coincidencia"]) < 3.0


def test_comparar_curriculos_detecta_copias():
    r = comparar_curriculos([{"id": 1, "texto": CV_FUERTE}, {"id": 2, "texto": CV_FUERTE + " "}, {"id": 3, "texto": "soldadura mecánica taller automotriz diésel"}])
    assert len(r["pares"]) == 1 and {r["pares"][0]["a"]["id"], r["pares"][0]["b"]["id"]} == {1, 2}


# --- Documentos ----------------------------------------------------------------------------------------------------
def test_extraer_docx():
    from docx import Document

    doc = Document()
    doc.add_paragraph("Solicito la licencia de funcionamiento para mi negocio.")
    b = io.BytesIO()
    doc.save(b)
    r = extraer_texto(b.getvalue())
    assert r["tipo"] == "docx" and "licencia" in r["texto"] and not r["usado_ocr"]


def test_formato_no_soportado():
    from procesamiento_documental.extraccion_texto import ErrorExtraccion

    with pytest.raises(ErrorExtraccion):
        extraer_texto(b"MZ\x90\x00 ejecutable")


def test_clasificador_de_documentos():
    assert clasificar("Señor Alcalde: solicito la renovación de mi licencia. Atentamente. Solicitud de trámite")["tipo"] == "solicitud"
    assert clasificar("Se hace constar que el señor ha cumplido. Se expide la presente constancia a solicitud del interesado")["tipo"] == "constancia"
    assert clasificar("zzz")["tipo"] == "sin_clasificar"


# --- Trámites ------------------------------------------------------------------------------------------------------
def test_politica_prioridad():
    assert prioridad_por_politica(-3, 15, 18, 3, 10, 0.9) == "critica"
    assert prioridad_por_politica(-1, 15, 16, 2, 5, 0.1) == "alta"
    assert prioridad_por_politica(14, 15, 1, 1, 2, 0.05) == "baja"


def test_historico_sintetico_reproducible():
    a, b = generar_historico(80, 7), generar_historico(80, 7)
    assert a["duracion_real_dias"].tolist() == b["duracion_real_dias"].tolist()
    assert (a["duracion_real_dias"] > 0).all()


def test_entrenamiento_registra_origen_y_supera_linea_base(directorio_modelos):
    import json

    meta = json.loads((directorio_modelos / "metadatos.json").read_text(encoding="utf-8"))
    assert meta["origen_datos"] == "sintetico_demostracion" and meta["advertencias"]
    m = meta["modelos"]["tiempo_atencion"]["metricas"]
    assert m["mae_dias"] < m["mae_linea_base_media_por_categoria"]
    assert meta["modelos"]["riesgo_retraso"]["metricas"]["auc_roc"] > 0.7


def _tramite(**kw):
    base = {"tramite_id": 1, "categoria_id": 6, "area_id": 3, "complejidad": 5, "num_documentos": 6, "carga_area": 10, "antiguedad_dias": 2, "dias_restantes": 28, "plazo_total_dias": 30, "estado": "en_evaluacion", "texto": "", "vecinos": []}
    return {**base, **kw}


def test_prediccion_lote(directorio_modelos, monkeypatch):
    monkeypatch.setattr(inferencia, "repositorio", RepositorioModelos(directorio_modelos))
    r = inferencia.predecir_lote([_tramite(), _tramite(tramite_id=2, categoria_id=8, area_id=2, complejidad=1, num_documentos=1, plazo_total_dias=5, dias_restantes=4.5, antiguedad_dias=0.5), _tramite(tramite_id=3, antiguedad_dias=45, dias_restantes=-15)])
    p = {x["tramite_id"]: x for x in r["predicciones"]}
    assert p[1]["dias_estimados"] > p[2]["dias_estimados"]  # licencia de edificación tarda más que copia de acta
    assert p[3]["prioridad_sugerida"] in ("alta", "critica")  # vencido nunca baja de alta
    assert all(0 <= x["riesgo_retraso"] <= 1 for x in p.values())
    assert p[3]["explicacion"]["factores_principales"]


def test_deteccion_de_duplicados_y_retraso_inusual(directorio_modelos, monkeypatch):
    monkeypatch.setattr(inferencia, "repositorio", RepositorioModelos(directorio_modelos))
    texto = "Solicitud de licencia de funcionamiento para bodega en la avenida principal"
    r = inferencia.predecir_lote([_tramite(texto=texto, vecinos=[{"id": 99, "texto": texto}]), _tramite(tramite_id=2, antiguedad_dias=120, dias_restantes=-90)])
    p = {x["tramite_id"]: x for x in r["predicciones"]}
    assert p[1]["es_anomalia"] and any("duplicado" in m.lower() for m in p[1]["motivos_anomalia"])
    assert p[2]["es_anomalia"] and any("Retraso inusual" in m for m in p[2]["motivos_anomalia"])


def test_modelos_no_entrenados(tmp_path):
    with pytest.raises(inferencia.ModelosNoEntrenados):
        RepositorioModelos(tmp_path).cargar()


# --- API -----------------------------------------------------------------------------------------------------------
def test_api_salud_y_clave_interna(monkeypatch):
    import configuracion
    import principal

    cliente = TestClient(principal.app)
    assert cliente.get("/salud").json()["estado"] == "operativo"
    monkeypatch.setattr(configuracion, "CLAVE_INTERNA", "secreta")
    assert cliente.get("/modelos").status_code == 401
    assert cliente.get("/modelos", headers={"x-clave-interna": "secreta"}).status_code == 200


def test_api_evaluar_curriculo():
    import principal

    r = TestClient(principal.app).post("/seleccion/evaluar", json={"texto": CV_FUERTE, "convocatoria": CONVOCATORIA})
    assert r.status_code == 200 and r.json()["porcentaje_coincidencia"] > 75
    assert TestClient(principal.app).post("/seleccion/evaluar", json={"texto": "corto", "convocatoria": {}}).status_code == 422
