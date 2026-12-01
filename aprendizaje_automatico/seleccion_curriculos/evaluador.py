"""
Evaluación de coincidencia entre un currículo y los requisitos de una convocatoria.

Método (versión "tfidf-coseno-v1"): combina
  - 40 %  similitud TF-IDF/coseno entre el currículo y el perfil del puesto (se reescala: similitud >= 0.35 ya es alta)
  - 60 %  cumplimiento ponderado de requisitos individuales (formación, experiencia, conocimientos, habilidades, idiomas)
Un requisito obligatorio incumplido limita el porcentaje máximo a 69 %.

El porcentaje es COINCIDENCIA CON LOS REQUISITOS. No es una probabilidad de contratación ni una predicción de
desempeño, y no sustituye la evaluación humana. No se usan datos personales (nombre, edad, sexo, etc.).
No se entrena ningún modelo supervisado: no existen etiquetas confiables de contrataciones reales.
"""
from __future__ import annotations

import re

from seleccion_curriculos.extraccion_curriculo import HABILIDADES, extraer_datos
from seleccion_curriculos.similitud import normalizar, similitud_textos

VERSION_METODO = "tfidf-coseno-v1"
PESO_SIMILITUD = 0.40
PESO_REQUISITOS = 0.60
TOPE_SIN_OBLIGATORIOS = 69.0
SIMILITUD_SATURACION = 0.35
RANGO_NIVEL = {"Secundaria completa": 1, "Técnico": 2, "Bachiller": 3, "Título profesional": 4, "Maestría": 5, "Doctorado": 6}

AFINES_FORMACION = {
    "administracion": ["administracion", "gestion publica", "gestion empresarial", "negocios", "contabilidad", "economia", "gestion"],
    "sistemas": ["sistemas", "computacion", "informatica", "software", "ingenieria de sistemas", "ciencias de la computacion", "telecomunicaciones", "electronica"],
    "civil": ["ingenieria civil", "ingeniero civil", "arquitectura", "arquitecto", "construccion"],
    "derecho": ["derecho", "abogado", "ciencias juridicas"],
    "contabilidad": ["contabilidad", "contador", "finanzas", "economia"],
}


def _contiene(texto_norm: str, termino: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(termino)}(?![a-z0-9])", texto_norm) is not None


def _habilidad_canonica(descripcion: str) -> str | None:
    d = normalizar(descripcion)
    for canonica, variantes in HABILIDADES.items():
        if normalizar(canonica) == d or any(v == d for v in variantes):
            return canonica
    for canonica, variantes in HABILIDADES.items():
        if any(_contiene(d, v) for v in variantes) or _contiene(d, normalizar(canonica)):
            return canonica
    return None


def _palabras_clave(descripcion: str) -> list[str]:
    ignorar = {"experiencia", "minima", "minimo", "anos", "ano", "labores", "conocimiento", "conocimientos", "nivel", "titulo", "profesional", "bachiller", "tecnico", "carreras", "afines", "en", "de", "o", "y", "con", "mas", "al", "del", "la", "el", "los", "las", "un", "una", "para"}
    return [p for p in normalizar(descripcion).split() if len(p) > 3 and p not in ignorar and not p.isdigit()]


def _evaluar_formacion(req: dict, datos: dict, texto_norm: str, convocatoria: dict) -> tuple[bool, str]:
    descripcion = normalizar(req["descripcion"])
    nivel_cv = datos.get("nivel_formacion")
    nivel_req = None
    for nivel, rango in sorted(RANGO_NIVEL.items(), key=lambda p: p[1]):
        if normalizar(nivel).split()[0] in descripcion:
            nivel_req = (nivel, rango)
    if "ingeniero" in descripcion or "arquitecto" in descripcion or "abogado" in descripcion or "licenciado" in descripcion:
        nivel_req = ("Título profesional", 4)
    nivel_ok = True
    if nivel_req:
        # "Bachiller o título técnico": cualquiera de los niveles nombrados basta
        nombrados = [(n, r) for n, r in RANGO_NIVEL.items() if normalizar(n).split()[0] in descripcion]
        minimo = min([r for _, r in nombrados], default=nivel_req[1])
        nivel_ok = bool(nivel_cv) and RANGO_NIVEL.get(nivel_cv, 0) >= minimo
    # Afinidad de carrera
    campos = [k for k, afines in AFINES_FORMACION.items() if any(a in descripcion for a in afines)]
    formacion_cv = " ".join(normalizar(f) for f in datos.get("formacion", [])) or texto_norm
    carrera_ok = True
    if campos:
        carrera_ok = any(_contiene(formacion_cv, a) or a in formacion_cv for c in campos for a in AFINES_FORMACION[c])
    cumple = nivel_ok and carrera_ok
    encontrado = datos["formacion"][0] if datos.get("formacion") else "No se identificó formación"
    return cumple, encontrado if cumple else f"{encontrado}" + ("" if nivel_ok else " (nivel inferior al solicitado)") + ("" if carrera_ok else " (carrera no afín)")


def _anios_requeridos(descripcion: str, defecto: float) -> float:
    m = re.search(r"(\d{1,2})\s*anos?", normalizar(descripcion))
    return float(m.group(1)) if m else defecto


def evaluar(texto: str, convocatoria: dict) -> dict:
    datos = extraer_datos(texto)
    texto_norm = normalizar(texto)
    requisitos = convocatoria.get("requisitos", [])
    perfil_puesto = " ".join(
        [convocatoria.get("puesto", ""), convocatoria.get("descripcion", ""), convocatoria.get("formacion_requerida", "")] + [r["descripcion"] for r in requisitos]
    )
    similitud = similitud_textos(perfil_puesto, [texto])[0]
    puntaje_similitud = min(similitud / SIMILITUD_SATURACION, 1.0)

    cumplidos, pendientes = [], []
    peso_total = peso_cumplido = 0.0
    obligatorio_incumplido = False
    for req in requisitos:
        tipo, peso, obligatorio = req["tipo"], float(req.get("peso", 1)), bool(req.get("obligatorio", True))
        evidencia, cumple = "", False
        if tipo == "formacion":
            cumple, evidencia = _evaluar_formacion(req, datos, texto_norm, convocatoria)
        elif tipo == "experiencia":
            minimo = _anios_requeridos(req["descripcion"], float(convocatoria.get("anios_experiencia_minimos", 0)))
            cumple = datos["anios_experiencia"] >= minimo
            evidencia = f"{datos['anios_experiencia']:.0f} años detectados (se piden {minimo:.0f})"
        elif tipo in ("conocimiento", "habilidad", "certificacion", "idioma"):
            canonica = _habilidad_canonica(req["descripcion"])
            if canonica and tipo != "idioma":
                cumple = canonica in datos["habilidades"]
                evidencia = f"Se encontró «{canonica}» en el currículo" if cumple else f"No se encontró «{canonica}»"
            elif tipo == "idioma":
                clave = normalizar(req["descripcion"]).split()[0]
                coincidencias = [i for i in datos["idiomas"] if normalizar(i).startswith(clave)]
                cumple = bool(coincidencias)
                evidencia = coincidencias[0] if coincidencias else f"No se encontró el idioma «{req['descripcion']}»"
            else:
                claves = _palabras_clave(req["descripcion"])
                halladas = [c for c in claves if _contiene(texto_norm, c)]
                cumple = bool(claves) and len(halladas) >= max(1, (len(claves) + 1) // 2)
                evidencia = f"Términos encontrados: {', '.join(halladas)}" if halladas else "No se encontraron términos del requisito"
        item = {"id": req.get("id"), "tipo": tipo, "descripcion": req["descripcion"], "obligatorio": obligatorio, "evidencia": evidencia}
        peso_total += peso
        if cumple:
            peso_cumplido += peso
            cumplidos.append(item)
        else:
            pendientes.append(item)
            if obligatorio:
                obligatorio_incumplido = True

    cumplimiento = (peso_cumplido / peso_total) if peso_total else puntaje_similitud
    porcentaje = 100.0 * (PESO_REQUISITOS * cumplimiento + PESO_SIMILITUD * puntaje_similitud)
    if obligatorio_incumplido:
        porcentaje = min(porcentaje, TOPE_SIN_OBLIGATORIOS)
    porcentaje = round(max(0.0, min(100.0, porcentaje)), 2)

    obligatorios_pendientes = [p for p in pendientes if p["obligatorio"]]
    partes = [
        f"Coincidencia con los requisitos: {porcentaje:.0f} %.",
        f"Cumple {len(cumplidos)} de {len(requisitos)} requisitos (cumplimiento ponderado {cumplimiento * 100:.0f} %); similitud textual con el perfil del puesto {similitud * 100:.0f} % (TF-IDF y coseno).",
    ]
    if obligatorios_pendientes:
        partes.append("Faltan requisitos obligatorios: " + "; ".join(p["descripcion"] for p in obligatorios_pendientes) + ". Por ello el porcentaje no supera 69 %.")
    elif pendientes:
        partes.append("No se encontraron requisitos deseables: " + "; ".join(p["descripcion"] for p in pendientes) + ".")
    partes.append("Resultado de apoyo: no es una probabilidad de contratación y debe ser revisado por una persona.")

    perfil = "Perfil con alta coincidencia" if porcentaje >= 80 else "Perfil con coincidencia media" if porcentaje >= 55 else "Perfil con baja coincidencia"
    return {
        "porcentaje_coincidencia": porcentaje,
        "similitud_tfidf": round(similitud, 4),
        "formacion_encontrada": "; ".join(datos["formacion"][:3]) or None,
        "anios_experiencia_detectados": datos["anios_experiencia"],
        "habilidades_identificadas": datos["habilidades"],
        "requisitos_cumplidos": cumplidos,
        "requisitos_pendientes": pendientes,
        "perfil_clasificado": perfil,
        "justificacion": " ".join(partes),
        "version_metodo": VERSION_METODO,
        "datos_extraidos": datos,
    }


def comparar_curriculos(curriculos: list[dict], umbral: float = 0.6) -> dict:
    """Pares de currículos con alta similitud (apoyo para detectar plantillas copiadas o perfiles equivalentes)."""
    from seleccion_curriculos.similitud import matriz_similitud

    if len(curriculos) < 2:
        return {"pares": []}
    matriz = matriz_similitud([c["texto"] for c in curriculos])
    pares = []
    for i in range(len(curriculos)):
        for j in range(i + 1, len(curriculos)):
            if matriz[i][j] >= umbral:
                pares.append({"a": {"id": curriculos[i]["id"], "nombre": curriculos[i].get("nombre")}, "b": {"id": curriculos[j]["id"], "nombre": curriculos[j].get("nombre")}, "similitud": round(float(matriz[i][j]), 3)})
    pares.sort(key=lambda p: -p["similitud"])
    return {"umbral": umbral, "pares": pares[:50], "nota": "Una similitud alta puede indicar texto copiado o un formato común; requiere revisión humana."}
