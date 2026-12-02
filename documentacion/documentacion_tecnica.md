# Documentación técnica — Municipalidad de Yau

Diagramas: `diagramas/01_arquitectura.svg` … `09_notificaciones.svg` (fuentes `.mmd`).

## 1. Estructura del repositorio
```
backend/src/{configuracion,middleware,servicios,controladores,rutas,validaciones,utilidades,tipos}
backend/pruebas/                 Vitest + Supertest
aprendizaje_automatico/{entrenamiento,predicciones,evaluacion,procesamiento_documental,seleccion_curriculos,pruebas}
frontend/src/{componentes,paginas,servicios,contextos,rutas,tipos,utilidades,estilos}
base_datos/{esquema.sql,datos_iniciales.sql,migraciones/}
```

## 2. Backend
* Capas: ruta → middleware (autenticación, permiso, validación) → controlador → servicio → base de datos (`mysql2`, consultas parametrizadas).
* **Autenticación**: bcrypt; JWT con `version_sesion` (cerrar sesión o cambiar contraseña revoca tokens); bloqueo 5 intentos / 15 min (HTTP 423); hash ficticio para igualar tiempos con usuarios inexistentes; recuperación con token de un solo uso almacenado con hash, sin enumeración de cuentas.
* **Autorización**: `exigirPermiso('modulo.accion')` + alcance de área (`tieneAlcanceDeArea`, `filtroAlcance`).
* **Validación**: zod con mensajes en español; errores centralizados `{ error, detalles[] }`.
* **Archivos**: firma real (PDF/PNG/JPG/DOCX), SHA-256, nombre aleatorio, protección contra *path traversal*, versionado.
* **Trámites**: máquina de estados (`TRANSICIONES`), observación obligatoria en observado/rechazado, asignación al trabajador con menor carga, historial inmutable con `visible_ciudadano`.
* **Notificaciones**: fila interna/portal + fila de `correo` con el resultado real (`enviado`/`fallido`/`omitido`); vigilancia horaria de vencimientos con deduplicación de 24 h.
* **Reportes**: JSON, PDF (pdfkit) y XLSX (exceljs) con documentos enmascarados.
* **OpenAPI**: generada por introspección de los routers en `/api/documentacion` y `/api/documentacion.json`.
* Seguridad HTTP: helmet, CORS por lista blanca (orígenes no permitidos no reciben cabeceras CORS), límites de peticiones, UTC forzado en cada conexión.

## 3. Motor de ML (FastAPI)
| Endpoint | Función |
|---|---|
| `GET /salud`, `GET /modelos` | Estado y métricas |
| `POST /entrenar/tramites` | Entrena los 4 modelos |
| `POST /predecir/lote` | Predicciones por lote |
| `POST /documentos/procesar`, `/documentos/clasificar` | Extracción de texto/OCR y clasificación |
| `POST /curriculos/procesar` | Extracción de datos del currículo |
| `POST /seleccion/evaluar`, `/seleccion/similitud` | Coincidencia con requisitos y similitud entre currículos |

Protegido por la cabecera `x-clave-interna` cuando `ML_CLAVE_INTERNA` está definida.

**Modelos**
* *Tiempo de atención*: Ridge / RandomForest / GradientBoosting, elegido por MAE en validación cruzada (objetivo `log1p`).
* *Riesgo de retraso*: RandomForest con etiqueta real «finalizó tarde», GroupKFold, sin `class_weight` para mantener probabilidades calibradas.
* *Prioridad*: RandomForest entrenado con etiquetas de la política institucional transparente; reglas duras (un trámite vencido nunca baja de *alta*).
* *Anomalías*: IsolationForest + reglas (demora inusual: puntaje < 0 y > 2× lo estimado y vencido; duplicado por TF-IDF coseno ≥ 0,85 entre trámites del mismo ciudadano y categoría en ±15 días; avance sin documentos).
* **Origen de datos**: reales si hay ≥ 150 finalizados (`ML_MINIMO_FILAS_REALES`); si no, sintéticos etiquetados `sintetico_demostracion`.
* Métricas de la demostración (datos sintéticos): MAE de tiempo 2,58 d frente a 3,31 d de la línea base; AUC de riesgo 0,89; exactitud de prioridad 0,96 (fidelidad a la política); *recall* de anomalías 1,0. **No son evidencia de desempeño real.**

**Selección de currículos (`tfidf-coseno-v1`)**: 40 % similitud TF-IDF/coseno (satura en 0,35) + 60 % cumplimiento ponderado de requisitos; requisito obligatorio incumplido ⇒ tope 69 %; sin atributos personales (hay una prueba que verifica que sexo y edad no cambian el resultado); no se entrena un modelo supervisado por falta de etiquetas fiables.

## 4. Base de datos
32 tablas (`base_datos/esquema.sql`, idempotente). Diagrama: `diagramas/07_entidad_relacion.svg`. Migraciones registradas en la tabla `migraciones`. Todas las fechas en UTC. Los datos de demostración llevan `es_sintetico = 1` y se generan de forma determinista (semilla 2026).

## 5. Frontend
React 18 + TypeScript + Vite + Tailwind. Rutas protegidas por espacio (`/app` personal, `/portal` ciudadano, `/postulante`) y por permiso. Token en `sessionStorage`; cualquier 401 cierra la sesión local. Cliente HTTP único en `servicios/api.ts`. Responsivo (verificado en 390 px sin desplazamiento horizontal).

## 6. Despliegue
`docker-compose.yml`: `mysql` (volumen, healthcheck), `motor_ml`, `backend`, `frontend` (nginx con proxy `/api`), red interna, `depends_on: service_healthy`, `restart: unless-stopped`. Variables en `.env` (ver `.env.example`).

## 7. Pruebas
* Backend: 74 pruebas (autenticación, roles, auditoría, configuración, ciudadanos, trámites, documentos, notificaciones, ML, áreas, panel, convocatorias, selección, portales, endpoints públicos, reportes).
* Frontend: 17 pruebas (cliente API, formato, rutas protegidas, inicio de sesión, asistente).
* ML: 19 pruebas Pytest.
* Postman: colección con prueba de estado < 500 en cada solicitud.

## 8. Limitaciones conocidas
* Los modelos de la demostración se entrenan con datos sintéticos.
* La extracción de currículos se basa en diccionarios y expresiones regulares: puede omitir información; por eso la evaluación humana es obligatoria.
* El OCR depende de la calidad de la imagen.
* El envío de correo requiere configurar un servidor SMTP propio.
