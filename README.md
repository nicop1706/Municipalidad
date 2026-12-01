# MUNICIPAL AI

**Sistema inteligente de gestión documental, trámites administrativos y selección de currículos mediante Machine Learning.**
Proyecto final del curso *Taller de Desarrollo de Aplicaciones con Machine Learning* (SENATI) — caso de estudio: Municipalidad Provincial de Yau.

> **Aviso importante.** Todos los datos de demostración (ciudadanos, trámites, documentos, postulantes) son **sintéticos** y están marcados con `es_sintetico = 1`. **No son información oficial** de la Municipalidad Provincial de Yau.
> Las recomendaciones algorítmicas **no sustituyen las decisiones administrativas**. El porcentaje de la selección de currículos indica **coincidencia con los requisitos del puesto**, nunca la probabilidad de contratación, y el sistema no toma decisiones definitivas de contratación.

## Qué incluye

| Área | Contenido |
|---|---|
| A. Gestión municipal | Ciudadanos, trámites (8 estados e historial), documentos (OCR, clasificación, duplicados, versiones), bandeja priorizada, predicciones y anomalías, notificaciones, áreas y personal, reportes PDF/Excel, auditoría, transparencia pública, asistente virtual |
| B. Selección de personal | Convocatorias, postulantes, currículos, evaluación TF-IDF + coseno con requisitos ponderados, evaluación humana obligatoria, entrevistas, historial |
| Transversal | Autenticación JWT, 9 roles con permisos, auditoría, notificaciones, portal ciudadano y portal del postulante |

## Arquitectura

```
Navegador ──► frontend (nginx :8080) ──/api──► backend (Express/TS :4000) ──► MySQL 8
                                                    └──► motor_ml (FastAPI :8000) ──► MySQL 8 (lectura)
```

* `frontend/` React + TypeScript + Vite + Tailwind + Recharts + Lucide.
* `backend/` Node + Express + TypeScript, API REST con JWT y Swagger.
* `aprendizaje_automatico/` Python + FastAPI + scikit-learn + pandas + numpy + joblib (+ Tesseract para OCR).
* `base_datos/` `esquema.sql`, `datos_iniciales.sql`, `migraciones/`.
* `documentacion/` manuales, documentación técnica y los 9 diagramas (`.mmd` + `.svg`).
* `postman/` colección con las 112 solicitudes de la API.

## Puesta en marcha con Docker

Requisitos: Docker y Docker Compose v2.

```bash
cp .env.example .env
# Edite .env: cambie BD_CONTRASENA, BD_CONTRASENA_ROOT, JWT_SECRETO (≥ 32 caracteres) y ML_CLAVE_INTERNA.
docker compose up --build -d
docker compose ps
docker compose logs -f backend
```

La primera vez, el backend aplica las migraciones, carga los datos iniciales y (si `SEMBRAR_DEMO=true`) los datos sintéticos de demostración; después entrena los modelos y calcula las predicciones. Ese paso final puede tardar un par de minutos.

| Servicio | URL |
|---|---|
| Aplicación web | http://localhost:8080 |
| API | http://localhost:4000/api/salud |
| Swagger (OpenAPI) | http://localhost:4000/api/documentacion |
| Motor de ML | http://localhost:8000/salud |

Detener sin perder datos: `docker compose down` (los volúmenes `datos_mysql`, `almacenamiento` y `modelos_ml` se conservan). **No use `down -v`** salvo que quiera borrar todo.

## Credenciales de demostración

Contraseña de todos los usuarios: el valor de `CONTRASENA_DEMO` (por defecto `Demo2026!`).

| Correo | Rol |
|---|---|
| `admin.general@demo.local` | Administrador general |
| `admin.municipal@demo.local` | Administrador municipal |
| `jefe.obras@demo.local` | Jefe de área |
| `personal.admin@demo.local` | Personal administrativo |
| `especialista@demo.local` | Especialista de trámites |
| `rrhh@demo.local` | Responsable de RR. HH. |
| `evaluador@demo.local` | Evaluador de currículos |
| `ciudadano@demo.local` | Ciudadano (portal) |
| `postulante@demo.local` | Postulante (portal) |

Para un entorno real ponga `SEMBRAR_DEMO=false`, cree sus propios usuarios y cambie las contraseñas.

## Desarrollo local (sin Docker)

```bash
# Base de datos: MySQL 8 con una base "municipal_ai" y un usuario con permisos
cd backend && npm install && npm run migrar && npm run desarrollo        # :4000
cd aprendizaje_automatico && python -m venv .venv && . .venv/bin/activate \
  && pip install -r requisitos.txt && uvicorn principal:app --port 8000   # :8000
cd frontend && npm install && npm run desarrollo                          # :5173 (proxy a :4000)
```

OCR requiere `tesseract-ocr` (+ paquete `spa`) y `poppler-utils` instalados en el sistema.

## Pruebas

```bash
cd backend && npm run probar                       # Vitest + Supertest (74 pruebas; las de ML requieren el motor en marcha)
cd frontend && npm run probar                      # Vitest + Testing Library (17 pruebas)
cd aprendizaje_automatico && pytest pruebas        # Pytest (19 pruebas)
```

Importe `postman/municipal_ai.postman_collection.json` en Postman, ejecute «POST /autenticacion/iniciar-sesion» y el resto de solicitudes usarán el token guardado.

## Modelos de ML: qué son y qué no son

* Tiempo de atención, riesgo de retraso, prioridad sugerida y anomalías.
* Si hay menos de 150 trámites reales finalizados (`ML_MINIMO_FILAS_REALES`), se entrena con **datos sintéticos de demostración** y la interfaz lo indica. Las métricas de esos entrenamientos **no demuestran desempeño real**.
* La prioridad se aprende de una **política institucional transparente** (`aprendizaje_automatico/predicciones/politica_prioridad.py`); su métrica mide fidelidad a esa política, no exactitud frente a decisiones humanas.
* En selección de currículos no se entrena ningún modelo supervisado: no existen etiquetas históricas fiables. Se usa TF-IDF + similitud del coseno y cumplimiento ponderado de requisitos.

## Documentación

* [Manual de instalación](documentacion/manual_instalacion.md)
* [Manual de usuario](documentacion/manual_usuario.md)
* [Documentación técnica](documentacion/documentacion_tecnica.md)
* Diagramas: [`documentacion/diagramas/`](documentacion/diagramas)

## Seguridad y privacidad

Contraseñas con bcrypt, JWT con versión de sesión revocable, bloqueo tras 5 intentos fallidos, autorización por permisos y alcance de área, validación con zod, consultas SQL parametrizadas, límites de peticiones, validación de archivos por firma real, cabeceras seguras, auditoría de acciones sensibles y documentos enmascarados en listados y reportes. Se contemplan los principios de la Ley N.º 29733 (consentimiento, finalidad, minimización). Los secretos viven en `.env`, que no se versiona.
