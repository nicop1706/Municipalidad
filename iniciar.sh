#!/usr/bin/env bash
# Crea .env con contraseñas aleatorias (solo si no existe) y levanta Municipalidad de Yau.
set -e
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  aleatorio() { head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n' | cut -c1-"$1"; }
  sed -e "s|^BD_CONTRASENA=.*|BD_CONTRASENA=$(aleatorio 24)|" \
      -e "s|^BD_CONTRASENA_ROOT=.*|BD_CONTRASENA_ROOT=$(aleatorio 24)|" \
      -e "s|^JWT_SECRETO=.*|JWT_SECRETO=$(aleatorio 64)|" \
      -e "s|^ML_CLAVE_INTERNA=.*|ML_CLAVE_INTERNA=$(aleatorio 32)|" .env.example > .env
  echo "Se generó .env con contraseñas aleatorias."
fi
docker compose up --build -d
echo "Listo. Abra http://localhost:8080  (usuario: admin.general@demo.local  contraseña: Demo2026!)"
echo "Seguimiento: docker compose logs -f backend"
