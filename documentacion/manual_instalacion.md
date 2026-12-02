# Manual de instalación — Municipalidad de Yau

## 1. Requisitos
* Docker Engine 24+ y Docker Compose v2.
* 4 GB de RAM libres y 5 GB de disco (las imágenes de ML y OCR son las más pesadas).
* Puertos libres: 8080 (web), 4000 (API), 8000 (ML). MySQL **no** se publica fuera de la red interna.

## 2. Instalación
1. Copie el proyecto y cree el archivo de entorno: `cp .env.example .env`.
2. Edite `.env`:
   * `BD_CONTRASENA`, `BD_CONTRASENA_ROOT`: contraseñas de MySQL.
   * `JWT_SECRETO`: cadena aleatoria de 32 caracteres o más (`openssl rand -hex 48`). En producción el backend se niega a arrancar si es más corta.
   * `ML_CLAVE_INTERNA`: clave compartida entre el backend y el motor de ML.
   * `SEMBRAR_DEMO`: `true` carga datos sintéticos; `false` para un entorno limpio.
   * `SMTP_*`: opcional. Sin SMTP, los correos se registran como **omitido** (nunca se simula un envío).
3. Levante los servicios: `docker compose up --build -d`.
4. Compruebe: `docker compose ps` (todos «healthy») y `curl http://localhost:4000/api/salud`.

## 3. Inicialización de la base de datos
Es automática al arrancar el backend: aplica `base_datos/migraciones/*.sql` (registrando cada una en la tabla `migraciones`), luego `datos_iniciales.sql` (roles, permisos, áreas, categorías, parámetros) y, si corresponde, los datos de demostración. Es idempotente: reiniciar no duplica datos.

Manual, dentro del contenedor:
```bash
docker compose exec backend node dist/utilidades/ejecutar_migraciones.js
docker compose exec backend node dist/utilidades/sembrar_demo.js     # solo demostración
```

## 4. Entrenamiento de los modelos
El backend lo dispara al sembrar la demostración. También desde la interfaz (Predicciones → «Reentrenar modelos», requiere permiso) o por API: `POST /api/predicciones/entrenar`. Los modelos se guardan en el volumen `modelos_ml`. Con menos de 150 trámites reales finalizados se usan datos sintéticos y queda indicado en la pantalla.

## 5. Operación diaria
| Acción | Comando |
|---|---|
| Ver estado | `docker compose ps` |
| Ver registros | `docker compose logs -f backend` (o `motor_ml`, `mysql`, `frontend`) |
| Detener | `docker compose down` (conserva los datos) |
| Actualizar | `git pull && docker compose up --build -d` |

No ejecute `docker compose down -v` en operación normal: elimina los volúmenes de datos.

## 6. Copias de seguridad
```bash
docker compose exec backend node dist/utilidades/respaldo.js
# deja el .sql en el volumen «almacenamiento», carpeta respaldos/ (permisos 600)
docker compose cp backend:/app/almacenamiento/respaldos ./respaldos
```
Respalde también el volumen `almacenamiento` (documentos y currículos). Restauración de la base:
`docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" muni_yau' < respaldos/respaldo-XXXX.sql`.

## 7. Seguridad en producción
* Publique el sitio detrás de HTTPS (proxy inverso o balanceador) y ajuste `ORIGENES_PERMITIDOS` y `URL_PUBLICA_FRONTEND`.
* Cierre los puertos 4000 y 8000 hacia el exterior (quite sus `ports:` en `docker-compose.yml`).
* Use `SEMBRAR_DEMO=false`, cambie todas las contraseñas y no versione `.env`.

## 8. Solución de problemas
| Síntoma | Causa probable |
|---|---|
| `backend` en «unhealthy» | MySQL aún inicia o `JWT_SECRETO` es corto: `docker compose logs backend` |
| Predicciones vacías | El motor de ML todavía entrena; espere o use «Reentrenar modelos» |
| OCR sin texto | Imagen de baja calidad; el motor lo marca en el procesamiento del documento |
| Correos «omitidos» | `SMTP_SERVIDOR` vacío: es el comportamiento esperado sin SMTP |
| Error 423 al ingresar | Cuenta bloqueada 15 min tras 5 intentos fallidos; un administrador puede desbloquearla |
