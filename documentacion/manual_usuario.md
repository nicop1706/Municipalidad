# Manual de usuario — Municipalidad de Yau

Todo el sistema está en español. Los datos de demostración son **sintéticos**. Las sugerencias del sistema **no sustituyen la decisión de las personas**.

## 1. Acceso
Ingrese en `/ingresar` con su correo y contraseña. Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. «¿Olvidó su contraseña?» envía instrucciones al correo sin revelar si la cuenta existe. Desde el menú de usuario puede cambiar su contraseña (se cierran las demás sesiones).

## 2. Ciudadano
* **Crear cuenta**: `/registro` (requiere aceptar el tratamiento de datos, Ley N.º 29733).
* **Nuevo trámite**: elija el tipo, vea plazo y documentos requeridos, describa su solicitud.
* **Mis trámites**: estado, fecha límite y **código de seguimiento**.
* **Detalle**: historial, adjuntar documentos (PDF, PNG o JPG, máx. 10 MB), **subsanar** documentos observados, descargar la **constancia** cuando corresponda y **calificar** la atención al finalizar.
* **Seguimiento público**: `/seguimiento` con el código y su documento de identidad.
* **Notificaciones** (campana): cambios de estado, observaciones, vencimientos.

## 3. Postulante
Cree una cuenta de postulante, abra «Convocatorias abiertas», lea los requisitos y suba su currículo (PDF o DOCX). En «Mis postulaciones» ve el estado y su historial. El proceso lo evalúan personas.

## 4. Personal municipal
* **Panel**: indicadores reales de la base de datos y gráficos.
* **Bandeja priorizada**: trámites abiertos ordenados por prioridad, vencimiento y riesgo de retraso. Es una recomendación de orden de trabajo.
* **Trámites**: filtros por estado, prioridad, área y retraso. En el detalle: cambiar estado (observación obligatoria para *observado* y *rechazado*), reasignar, derivar, **cambiar prioridad con justificación**, anular con motivo, subir y revisar documentos, ver el historial y el apoyo analítico (tiempo estimado, riesgo, factores y anomalías).
* **Ciudadanos**: búsqueda, alta y edición. El número de documento se enmascara en listados; ver un detalle queda auditado.
* **Documentos**: búsqueda por nombre o contenido (incluye OCR), tipo sugerido vs. registrado, observar o levantar observación, versiones y duplicados.
* **Predicciones y anomalías**: resumen, métricas de cada modelo (con su origen de datos), anomalías con motivos; recalcular y reentrenar.
* **Áreas y personal**: áreas, trabajadores y carga laboral; redistribución de carga.
* **Notificaciones**: bandeja propia y **registro de envíos** con el resultado real (enviado / fallido / omitido).
* **Reportes**: elija reporte, filtre y exporte PDF o Excel (documentos enmascarados).
* **Auditoría**: quién, qué, cuándo y desde qué IP.
* **Configuración**: usuarios, roles y permisos, categorías de trámites y parámetros.

## 5. Selección de personal (RR. HH. y evaluadores)
1. **Convocatorias**: cree en borrador con requisitos evaluables (tipo, descripción, peso, obligatorio) y publique. No use criterios discriminatorios.
2. **Postulantes**: registre al postulante (con consentimiento) y suba su currículo a una convocatoria publicada.
3. **Analizar currículos**: el sistema extrae formación, experiencia, habilidades, certificaciones e idiomas (con OCR si es escaneado) y calcula la **coincidencia con los requisitos**. Un requisito obligatorio incumplido limita el resultado a 69 %. **No es una probabilidad de contratación.**
4. **Evaluación humana**: registre al menos una evaluación para poder preseleccionar o seleccionar.
5. **Estados**: postulado → en revisión → en evaluación → preseleccionado → entrevista → seleccionado / no seleccionado. La decisión final siempre requiere sustento escrito.

## 6. Transparencia y asistente
`/transparencia` muestra indicadores agregados sin datos personales. `/asistente` responde con reglas y reconoce cuando no tiene información.

## 7. Roles
| Rol | Alcance principal |
|---|---|
| Administrador general | Todo, incluida la configuración |
| Administrador municipal | Gestión municipal, reportes y auditoría |
| Jefe de área | Trámites de su área, asignación y prioridad |
| Personal administrativo / Especialista | Registro y atención de trámites, documentos |
| Responsable de RR. HH. | Convocatorias, postulantes y decisiones de selección |
| Evaluador de currículos | Analizar y evaluar currículos (no decide estados) |
| Ciudadano / Postulante | Su propio portal |
