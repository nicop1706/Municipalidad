"""
Extracción de información de currículos mediante procesamiento de lenguaje natural basado en reglas y diccionarios.

Extrae: formación académica, experiencia laboral (años), conocimientos y habilidades, certificaciones, idiomas.
Es deliberadamente conservadora: solo reporta lo que aparece en el texto, y nunca infiere atributos personales
(edad, sexo, estado civil, nacionalidad, foto) para evitar criterios discriminatorios.
"""
from __future__ import annotations

import re
import unicodedata
from datetime import date

from seleccion_curriculos.similitud import normalizar

# Diccionario de habilidades: nombre canónico -> variantes (ya normalizadas, sin tildes)
HABILIDADES: dict[str, list[str]] = {
    "Microsoft Excel": ["excel", "hojas de calculo"],
    "Microsoft Word": ["word", "procesador de textos"],
    "Microsoft Office": ["ofimatica", "microsoft office", "office"],
    "SQL": ["sql", "mysql", "postgresql", "base de datos", "bases de datos"],
    "Python": ["python"],
    "JavaScript": ["javascript", "typescript", "node.js", "react"],
    "Gestión documental": ["gestion documental", "archivo", "archivistica", "tramite documentario", "mesa de partes"],
    "Atención al ciudadano": ["atencion al ciudadano", "atencion al publico", "atencion al cliente", "orientacion al ciudadano"],
    "Redacción administrativa": ["redaccion administrativa", "redaccion de documentos", "redaccion de oficios", "elaboracion de informes"],
    "Contrataciones del Estado": ["contrataciones del estado", "ley de contrataciones", "osce", "contrataciones publicas"],
    "SIAF": ["siaf"],
    "SEACE": ["seace"],
    "Contabilidad gubernamental": ["contabilidad gubernamental", "contabilidad publica"],
    "Presupuesto público": ["presupuesto publico", "presupuesto por resultados"],
    "Derecho administrativo": ["derecho administrativo", "procedimiento administrativo"],
    "AutoCAD": ["autocad", "civil 3d"],
    "Topografía": ["topografia", "estacion total", "levantamiento topografico"],
    "Supervisión de obras": ["supervision de obras", "supervisor de obras", "residente de obra", "inspector de obras", "supervision de obra"],
    "Gestión de proyectos": ["gestion de proyectos", "gerencia de proyectos", "gestion de obras"],
    "Trabajo en equipo": ["trabajo en equipo"],
    "Liderazgo": ["liderazgo", "liderar equipos"],
    "Comunicación efectiva": ["comunicacion efectiva", "comunicacion asertiva"],
    "Resolución de problemas": ["resolucion de problemas"],
    "Archivística": ["archivistica"],
    "Trabajo social": ["trabajo social", "programas sociales"],
    "Recursos humanos": ["recursos humanos", "gestion del talento", "seleccion de personal"],
    "Gestión tributaria": ["gestion tributaria", "tributacion", "impuesto predial"],
    "Análisis de datos": ["analisis de datos", "power bi", "tableau"],
    "Soporte técnico": ["soporte tecnico", "mantenimiento de equipos", "mesa de ayuda", "help desk"],
    "Redes": ["redes", "cisco", "ccna", "cableado estructurado", "administracion de redes"],
    "Planeamiento estratégico": ["planeamiento estrategico", "planificacion estrategica"],
    "Gestión pública": ["gestion publica", "administracion publica", "sector publico"],
}

IDIOMAS = {
    "Inglés": ["ingles", "english"],
    "Quechua": ["quechua"],
    "Aimara": ["aimara"],
    "Portugués": ["portugues"],
    "Francés": ["frances"],
}

NIVELES_FORMACION = [
    ("Doctorado", ["doctorado", "doctor en"]),
    ("Maestría", ["maestria", "magister", "master"]),
    ("Título profesional", ["titulado", "titulo profesional", "ingeniero ", "arquitecto ", "abogado ", "licenciado", "contador publico"]),
    ("Bachiller", ["bachiller"]),
    ("Técnico", ["tecnico en", "titulo tecnico", "instituto superior", "tecnica superior", "profesional tecnico"]),
    ("Secundaria completa", ["secundaria completa", "educacion secundaria"]),
]

PALABRAS_CERTIFICACION = ["certificacion", "certificado", "diplomado", "curso", "taller", "capacitacion", "especializacion"]


def _lineas_seccion(texto: str, titulos: list[str], siguientes: list[str]) -> list[str]:
    """Líneas entre un encabezado de sección y el siguiente encabezado conocido."""
    lineas = [l.strip() for l in texto.splitlines()]
    resultado, dentro = [], False
    for linea in lineas:
        n = normalizar(linea)
        if any(n == t or n.startswith(t + " ") and len(n) < len(t) + 25 for t in titulos):
            dentro = True
            continue
        if dentro and any(n == s or n.startswith(s + " ") and len(n) < len(s) + 25 for s in siguientes):
            break
        if dentro and linea:
            resultado.append(linea)
    return resultado


ENCABEZADOS = ["perfil profesional", "perfil", "formacion academica", "formacion", "estudios", "educacion", "experiencia laboral", "experiencia profesional", "experiencia",
               "conocimientos y habilidades", "conocimientos", "habilidades", "cursos y certificaciones", "certificaciones", "cursos", "capacitacion", "idiomas", "referencias", "datos personales"]


def extraer_formacion(texto: str) -> list[str]:
    seccion = _lineas_seccion(texto, ["formacion academica", "formacion", "estudios", "educacion", "estudios realizados"], [e for e in ENCABEZADOS if e not in ("formacion academica", "formacion", "estudios", "educacion")])
    candidatas = seccion or [l for l in texto.splitlines() if any(k in normalizar(l) for _, claves in NIVELES_FORMACION for k in claves)]
    return [re.sub(r"^[-•*\s]+", "", l)[:200] for l in candidatas if l.strip()][:8]


def nivel_formacion(formacion: list[str], texto: str) -> str | None:
    fuente = " ".join(normalizar(f) for f in formacion) or normalizar(texto)
    for nivel, claves in NIVELES_FORMACION:
        if any(k.strip() in fuente for k in claves):
            return nivel
    return None


def _rangos_anios(texto: str) -> list[tuple[int, int]]:
    anio_actual = date.today().year
    rangos = []
    # Se conservan los guiones (normalizar() los elimina): solo se pasa a minúsculas y se quitan tildes.
    sin_tildes = "".join(c for c in unicodedata.normalize("NFKD", texto.lower()) if not unicodedata.combining(c))
    for a, b in re.findall(r"((?:19|20)\d{2})\s*(?:-|–|—|\ba\b|\bal\b|hasta)\s*((?:19|20)\d{2}|actualidad|presente|actual|la fecha)", sin_tildes):
        inicio = int(a)
        fin = anio_actual if not b.isdigit() else int(b)
        if 1970 <= inicio <= fin <= anio_actual + 1:
            rangos.append((inicio, fin))
    return rangos


def anios_experiencia(texto: str) -> float:
    """Años de experiencia: prioriza una declaración explícita; si no, une los rangos de fechas sin contar solapes."""
    n = normalizar(texto)
    declarados = [int(x) for x in re.findall(r"(\d{1,2})\s*(?:\+)?\s*anos?\s+de\s+experiencia", n)]
    declarados += [int(x) for x in re.findall(r"experiencia\s+(?:de|mayor a|mayor de)?\s*(\d{1,2})\s*anos", n)]
    declarados += [int(x) for x in re.findall(r"total\s*:?\s*(\d{1,2})\s*anos", n)]
    rangos = sorted(_rangos_anios(texto))
    union, total = [], 0
    for inicio, fin in rangos:
        if union and inicio <= union[-1][1]:
            union[-1][1] = max(union[-1][1], fin)
        else:
            union.append([inicio, fin])
    total = sum(max(f - i, 0) for i, f in union)
    if declarados:
        return float(max(declarados))  # declaración explícita del postulante
    return float(total)


def extraer_experiencia(texto: str) -> list[str]:
    seccion = _lineas_seccion(texto, ["experiencia laboral", "experiencia profesional", "experiencia"], [e for e in ENCABEZADOS if not e.startswith("experiencia")])
    return [re.sub(r"^[-•*\s]+", "", l)[:200] for l in seccion if l.strip()][:10]


def extraer_habilidades(texto: str) -> list[str]:
    n = f" {normalizar(texto)} "
    encontradas = []
    for canonica, variantes in HABILIDADES.items():
        if any(re.search(rf"(?<![a-z0-9]){re.escape(v)}(?![a-z0-9])", n) for v in variantes):
            encontradas.append(canonica)
    return encontradas


def extraer_idiomas(texto: str) -> list[str]:
    n = normalizar(texto)
    salida = []
    for nombre, variantes in IDIOMAS.items():
        for v in variantes:
            m = re.search(rf"{v}[^\n.;,]{{0,40}}", n)
            if m:
                nivel = re.search(r"(basico|intermedio|avanzado|nativo|bilingue)", m.group(0))
                salida.append(f"{nombre}" + (f" ({nivel.group(1)})" if nivel else ""))
                break
    return salida


def extraer_certificaciones(texto: str) -> list[str]:
    seccion = _lineas_seccion(texto, ["cursos y certificaciones", "certificaciones", "cursos", "capacitacion", "cursos y capacitaciones"], [e for e in ENCABEZADOS if e not in ("cursos y certificaciones", "certificaciones", "cursos", "capacitacion")])
    if not seccion:
        seccion = [l for l in texto.splitlines() if any(p in normalizar(l) for p in PALABRAS_CERTIFICACION)]
    return [re.sub(r"^[-•*\s]+", "", l)[:200] for l in seccion if l.strip() and normalizar(l) not in ("ninguno", "ninguna")][:10]


def extraer_datos(texto: str) -> dict:
    formacion = extraer_formacion(texto)
    return {
        "formacion": formacion,
        "nivel_formacion": nivel_formacion(formacion, texto),
        "experiencia": extraer_experiencia(texto),
        "anios_experiencia": anios_experiencia(texto),
        "habilidades": extraer_habilidades(texto),
        "certificaciones": extraer_certificaciones(texto),
        "idiomas": extraer_idiomas(texto),
        "longitud_texto": len(texto),
    }
