"""Configuración del motor de Machine Learning (variables de entorno)."""
import os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DIRECTORIO_MODELOS = Path(os.environ.get("DIRECTORIO_MODELOS", RAIZ / "modelos"))
DIRECTORIO_DATOS = Path(os.environ.get("DIRECTORIO_DATOS", RAIZ / "datos"))

CLAVE_INTERNA = os.environ.get("ML_CLAVE_INTERNA", "")
SEMILLA = int(os.environ.get("ML_SEMILLA", "2026"))

# Mínimo de trámites finalizados REALES (no sintéticos) para entrenar con datos reales.
MINIMO_FILAS_REALES = int(os.environ.get("ML_MINIMO_FILAS_REALES", "150"))
MINIMO_FILAS_ENTRENAMIENTO = 60


def url_base_datos() -> str:
    """URL SQLAlchemy de MySQL a partir de las variables de entorno."""
    servidor = os.environ.get("BD_SERVIDOR", "localhost")
    puerto = os.environ.get("BD_PUERTO", "3306")
    nombre = os.environ.get("BD_NOMBRE", "municipal_ai")
    usuario = os.environ.get("BD_USUARIO", "muni")
    contrasena = os.environ.get("BD_CONTRASENA", "")
    from urllib.parse import quote_plus

    return f"mysql+pymysql://{quote_plus(usuario)}:{quote_plus(contrasena)}@{servidor}:{puerto}/{nombre}?charset=utf8mb4"
