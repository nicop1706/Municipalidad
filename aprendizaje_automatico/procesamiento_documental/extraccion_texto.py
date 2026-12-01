"""Extracción de texto de PDF, DOCX e imágenes. Aplica OCR (Tesseract) cuando el documento es escaneado."""
from __future__ import annotations

import io
import shutil

MINIMO_CARACTERES_PDF_DIGITAL = 40  # por debajo de este promedio por página se considera escaneado


class ErrorExtraccion(Exception):
    pass


def tipo_por_contenido(contenido: bytes) -> str:
    if contenido[:5] == b"%PDF-":
        return "pdf"
    if contenido[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if contenido[:3] == b"\xff\xd8\xff":
        return "jpg"
    if contenido[:2] == b"PK" and b"word/" in contenido[:200000]:
        return "docx"
    raise ErrorExtraccion("Formato no soportado. Use PDF, DOCX, PNG o JPG.")


def ocr_disponible() -> bool:
    return shutil.which("tesseract") is not None


def _ocr_imagen(imagen) -> str:
    import pytesseract

    idiomas = "spa+eng"
    try:
        disponibles = pytesseract.get_languages(config="")
        idiomas = "spa+eng" if "spa" in disponibles else "eng"
    except Exception:
        pass
    return pytesseract.image_to_string(imagen, lang=idiomas)


def _extraer_pdf(contenido: bytes) -> tuple[str, bool, str | None]:
    from pypdf import PdfReader

    try:
        lector = PdfReader(io.BytesIO(contenido))
        if lector.is_encrypted:
            raise ErrorExtraccion("El PDF está protegido con contraseña.")
        paginas = [(p.extract_text() or "") for p in lector.pages]
    except ErrorExtraccion:
        raise
    except Exception as error:
        raise ErrorExtraccion(f"No se pudo leer el PDF: {error}") from error
    texto = "\n".join(paginas).strip()
    promedio = len(texto) / max(len(paginas), 1)
    if promedio >= MINIMO_CARACTERES_PDF_DIGITAL:
        return texto, False, None
    # PDF escaneado (sin capa de texto): rasterizar y aplicar OCR
    if not ocr_disponible():
        return texto, False, "El PDF parece escaneado pero el OCR (Tesseract) no está disponible en este entorno."
    try:
        from pdf2image import convert_from_bytes

        imagenes = convert_from_bytes(contenido, dpi=200, first_page=1, last_page=15)
        ocr = "\n".join(_ocr_imagen(i) for i in imagenes).strip()
        return ocr, True, None if ocr else "El OCR no encontró texto legible."
    except Exception as error:
        return texto, False, f"Falló el OCR del PDF escaneado: {error}"


def _extraer_docx(contenido: bytes) -> tuple[str, bool, str | None]:
    from docx import Document

    try:
        doc = Document(io.BytesIO(contenido))
    except Exception as error:
        raise ErrorExtraccion(f"No se pudo leer el DOCX: {error}") from error
    partes = [p.text for p in doc.paragraphs if p.text.strip()]
    for tabla in doc.tables:
        for fila in tabla.rows:
            partes.append(" | ".join(c.text.strip() for c in fila.cells if c.text.strip()))
    return "\n".join(partes).strip(), False, None


def _extraer_imagen(contenido: bytes) -> tuple[str, bool, str | None]:
    if not ocr_disponible():
        return "", False, "El OCR (Tesseract) no está disponible en este entorno."
    from PIL import Image

    try:
        imagen = Image.open(io.BytesIO(contenido))
        imagen.load()
        texto = _ocr_imagen(imagen).strip()
        return texto, True, None if texto else "El OCR no encontró texto legible en la imagen."
    except Exception as error:
        raise ErrorExtraccion(f"No se pudo procesar la imagen: {error}") from error


def extraer_texto(contenido: bytes) -> dict:
    """Devuelve {tipo, texto, usado_ocr, advertencia}."""
    tipo = tipo_por_contenido(contenido)
    if tipo == "pdf":
        texto, ocr, aviso = _extraer_pdf(contenido)
    elif tipo == "docx":
        texto, ocr, aviso = _extraer_docx(contenido)
    else:
        texto, ocr, aviso = _extraer_imagen(contenido)
    return {"tipo": tipo, "texto": texto, "usado_ocr": ocr, "advertencia": aviso}
