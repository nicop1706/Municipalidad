"""Similitud de textos con TF-IDF y similitud de coseno (técnica base obligatoria del proyecto)."""
from __future__ import annotations

import re
import unicodedata

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

PALABRAS_VACIAS = [
    "de", "la", "el", "en", "y", "a", "los", "las", "del", "se", "por", "con", "para", "un", "una", "al", "lo", "como", "mas", "o", "su", "sus",
    "que", "es", "son", "sobre", "entre", "este", "esta", "ser", "han", "fue", "sin", "sus", "ha", "le", "les", "ya", "muy", "tambien",
]


def normalizar(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", (texto or "").lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    texto = re.sub(r"[^a-z0-9+#.\s]", " ", texto)
    return re.sub(r"\s+", " ", texto).strip()


def _vectorizador() -> TfidfVectorizer:
    return TfidfVectorizer(preprocessor=normalizar, stop_words=PALABRAS_VACIAS, ngram_range=(1, 2), sublinear_tf=True, min_df=1)


def similitud_textos(referencia: str, candidatos: list[str]) -> list[float]:
    """Similitud de coseno (0 a 1) entre un texto de referencia y cada candidato."""
    if not candidatos or not normalizar(referencia):
        return [0.0] * len(candidatos)
    try:
        matriz = _vectorizador().fit_transform([referencia, *candidatos])
    except ValueError:  # vocabulario vacío
        return [0.0] * len(candidatos)
    return [float(x) for x in cosine_similarity(matriz[0], matriz[1:])[0]]


def matriz_similitud(textos: list[str]) -> np.ndarray:
    try:
        matriz = _vectorizador().fit_transform(textos)
    except ValueError:
        return np.zeros((len(textos), len(textos)))
    return cosine_similarity(matriz)
