# Municipalidad de Yau

Sistema web para la gestión de documentos, trámites administrativos y selección de currículos con Machine Learning.
Proyecto final del curso _Taller de Desarrollo de Aplicaciones con Machine Learning_ (SENATI). Caso de estudio: Municipalidad Provincial de Yau.

---

## ¿Por qué se ejecuta de forma local?

El sistema no está publicado en internet: se entrega como código para que usted lo ejecute en su propia computadora. Se hizo así por estas razones:

1. **Tiene varias partes que trabajan juntas.** Una página web (React), un servidor (Node.js), un motor de Machine Learning (Python) y una base de datos (MySQL). Para revisarlo hay que tener las cuatro funcionando a la vez.
2. **Docker las levanta todas con un solo comando.** No hay que instalar Node, Python ni MySQL por separado, y funciona igual en cualquier computadora.
3. **Los datos quedan en su equipo.** La base de datos, los documentos subidos y los modelos entrenados se guardan en su máquina y no se envían a ningún servidor externo.
4. **Puede comprobar cómo funciona de verdad.** Al ejecutarlo, el sistema crea las tablas, carga los datos iniciales, entrena los modelos y deja la aplicación lista para usar.

## Requisitos

- **Docker Desktop** instalado y abierto (Windows, Mac o Linux).
- Unos 4 GB de memoria libre y conexión a internet la primera vez (descarga las imágenes).
- Puertos libres en su computadora: **8080** (web), **4000** (API) y **8000** (motor ML). Si alguno está ocupado, vea la sección de problemas frecuentes.

## Cómo ejecutarlo

**1. Descargue el proyecto**

```bash
git clone https://github.com/nicop1706/Municipalidad.git
cd Municipalidad
git checkout develop
```

**2. Cree el archivo de configuración `.env`**

En **Windows (PowerShell)**, dentro de la carpeta del proyecto, copie y pegue este bloque. Crea el archivo con contraseñas aleatorias:

```powershell
function K($n){ -join ((48..57)+(97..122) | Get-Random -Count $n | % {[char]$_}) }
@"
BD_NOMBRE=muni_yau
BD_USUARIO=muni
BD_CONTRASENA=$(K 20)
BD_CONTRASENA_ROOT=$(K 20)
JWT_SECRETO=$(K 48)
ML_CLAVE_INTERNA=$(K 32)
"@ | Set-Content .env -Encoding ascii
```

En **Linux o Mac**, basta con ejecutar `./iniciar.sh`, que crea el `.env` y levanta todo (en ese caso salte al paso 4).

**3. Levante el sistema**

```powershell
docker compose up --build -d
docker compose ps
```

La primera vez tarda varios minutos. Espere a que los **4 servicios** (`mysql`, `motor_ml`, `backend`, `frontend`) aparezcan como `healthy`.

**4. Abra la aplicación**

Entre a **http://localhost:8080** en el navegador.

| Servicio                          | Dirección                               |
| --------------------------------- | --------------------------------------- |
| Aplicación web                    | http://localhost:8080                   |
| API (estado)                      | http://localhost:4000/api/salud         |
| Documentación de la API (Swagger) | http://localhost:4000/api/documentacion |
| Motor de Machine Learning         | http://localhost:8000/salud             |

**Para apagarlo:** `docker compose down` (conserva los datos). Para borrar todo y empezar de cero: `docker compose down -v`.

## Usuarios para probar

Todos usan la contraseña **`Demo2026!`**.

| Correo                     | Rol                      | Qué puede ver                         |
| -------------------------- | ------------------------ | ------------------------------------- |
| `admin.general@demo.local` | Administrador general    | Todo el sistema                       |
| `especialista@demo.local`  | Especialista de trámites | Trámites y bandeja                    |
| `rrhh@demo.local`          | Responsable de RR. HH.   | Convocatorias y selección de personal |
| `evaluador@demo.local`     | Evaluador de currículos  | Evaluación de postulantes             |
| `ciudadano@demo.local`     | Ciudadano                | Portal del ciudadano                  |
| `postulante@demo.local`    | Postulante               | Portal del postulante                 |

También existen `admin.municipal`, `jefe.obras` y `personal.admin` (mismo dominio `@demo.local`).

**Recorrido sugerido para revisar:** ingrese como administrador general → _Panel_ (indicadores y gráficos) → _Trámites_ (abrir uno y ver su historial) → _Documentos_ → _Selección_ (resultados de una convocatoria) → _Predicciones_. Luego ingrese como ciudadano para ver el portal y el seguimiento público de un trámite.

## Qué incluye el sistema

- **Gestión municipal:** ciudadanos, trámites con 8 estados e historial, documentos (OCR, clasificación, versiones), bandeja priorizada, notificaciones, áreas, reportes en PDF y Excel, auditoría y portal de transparencia.
- **Selección de personal:** convocatorias, postulantes, currículos, evaluación de coincidencia con los requisitos del puesto y registro de entrevistas.
- **Transversal:** autenticación con JWT, 9 roles con permisos, portal del ciudadano y portal del postulante.

## Tecnologías

| Parte            | Tecnología                                      |
| ---------------- | ----------------------------------------------- |
| Interfaz         | React, TypeScript, Vite, Tailwind CSS, Recharts |
| Servidor         | Node.js, Express, TypeScript, JWT, Swagger      |
| Machine Learning | Python, FastAPI, scikit-learn, pandas           |
| Base de datos    | MySQL 8                                         |
| Despliegue       | Docker y Docker Compose                         |

Estructura de carpetas: `frontend/`, `backend/`, `aprendizaje_automatico/`, `base_datos/`, `documentacion/` (manuales y diagramas, incluido el entidad-relación) y `postman/`.

## Alcance y límites del Machine Learning

- Los datos de ciudadanos, trámites y postulantes que trae el sistema son **de demostración, generados para el proyecto**. No son información oficial de la Municipalidad Provincial de Yau.
- Los modelos predicen tiempo de atención, riesgo de retraso y prioridad sugerida. Como no hay suficientes trámites reales, se entrenan con esos datos generados, por lo que sus métricas **no demuestran desempeño en un caso real**.
- En la selección de currículos el porcentaje indica la **coincidencia con los requisitos del puesto**, no la probabilidad de contratar. No se entrena un modelo supervisado porque no hay historial confiable de contrataciones.
- Las recomendaciones del sistema **no sustituyen las decisiones administrativas**: siempre decide una persona.

## Pruebas automáticas

```bash
cd backend && npm install && npm run probar            # pruebas del servidor
cd frontend && npm install && npm run probar           # pruebas de la interfaz
cd aprendizaje_automatico && pytest pruebas            # pruebas del motor ML
```

(Las pruebas del servidor necesitan MySQL y el motor ML en marcha.)

## Problemas frecuentes

| Problema                                     | Solución                                                                                                                                                                                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `error during connect` / no encuentra Docker | Abra Docker Desktop y espere a que diga "Running". Compruebe con `docker info`.                                                                                                                                                                                   |
| `variable is not set`                        | Falta el archivo `.env`. Repita el paso 2 en la carpeta del proyecto.                                                                                                                                                                                             |
| `port is already allocated`                  | Otro programa usa 8080, 4000 u 8000. Añada al `.env` otros puertos, por ejemplo `PUERTO_FRONTEND=8480`, `PUERTO_BACKEND=4480`, `PUERTO_ML=8490`, `ORIGENES_PERMITIDOS=http://localhost:8480` y `URL_PUBLICA_FRONTEND=http://localhost:8480`, y vuelva a levantar. |
| La página queda cargando al inicio           | La primera vez el sistema entrena los modelos y puede tardar un par de minutos. Vea el avance con `docker compose logs -f backend`.                                                                                                                               |
| Los datos no cargan tras cambiar el `.env`   | Las contraseñas de la base quedan guardadas la primera vez. Ejecute `docker compose down -v` y levante de nuevo.                                                                                                                                                  |

## Documentación

- [Manual de instalación](documentacion/manual_instalacion.md)
- [Manual de usuario](documentacion/manual_usuario.md)
- [Documentación técnica](documentacion/documentacion_tecnica.md)
- [Diagramas](documentacion/diagramas) (arquitectura, casos de uso, flujo del trámite, entidad-relación y otros)

## Uso de herramientas de IA

Durante el desarrollo se utilizó un asistente de inteligencia artificial como apoyo para el código y la documentación. El equipo revisó, probó y puede explicar el funcionamiento del sistema.
