-- =====================================================================
-- Municipalidad de Yau - Datos iniciales de catálogo (no son datos de demostración)
-- Roles, permisos, áreas, categorías de trámites, habilidades y parámetros.
-- Los usuarios y los datos de demostración los genera `npm run sembrar`
-- porque las contraseñas deben guardarse con hash bcrypt.
-- =====================================================================
SET NAMES utf8mb4;

INSERT IGNORE INTO roles (codigo, nombre, descripcion) VALUES
('administrador_general','Administrador general','Control total del sistema'),
('administrador_municipal','Administrador municipal','Gestión institucional y supervisión'),
('jefe_area','Jefe de área','Supervisa trámites y personal de su área'),
('personal_administrativo','Personal administrativo','Registra y da seguimiento a trámites'),
('especialista_tramites','Especialista de trámites','Evalúa y resuelve trámites asignados'),
('responsable_rrhh','Responsable de recursos humanos','Administra convocatorias y selección'),
('evaluador_curriculos','Evaluador de currículos','Evalúa postulantes y currículos'),
('ciudadano','Ciudadano','Usuario del portal ciudadano'),
('postulante','Postulante','Usuario del portal de postulaciones');

INSERT IGNORE INTO permisos (codigo, descripcion) VALUES
('panel.ver','Ver el panel principal'),
('notificaciones.ver','Ver notificaciones propias'),
('ciudadanos.ver','Consultar ciudadanos'),
('ciudadanos.gestionar','Registrar y editar ciudadanos'),
('tramites.ver','Consultar trámites'),
('tramites.crear','Registrar trámites'),
('tramites.editar','Editar trámites y cambiar su estado'),
('tramites.anular','Anular trámites'),
('tramites.priorizar','Modificar la prioridad de un trámite'),
('tramites.asignar','Asignar trámites a trabajadores'),
('documentos.ver','Consultar documentos'),
('documentos.subir','Subir documentos'),
('documentos.descargar','Descargar documentos'),
('predicciones.ver','Ver predicciones de ML'),
('predicciones.ejecutar','Ejecutar predicciones y entrenamiento'),
('areas.ver','Consultar áreas y personal'),
('areas.gestionar','Gestionar áreas y personal'),
('reportes.ver','Generar y exportar reportes'),
('auditoria.ver','Consultar la auditoría'),
('usuarios.gestionar','Gestionar usuarios'),
('configuracion.gestionar','Gestionar la configuración'),
('convocatorias.ver','Consultar convocatorias'),
('convocatorias.gestionar','Crear, editar, publicar y cerrar convocatorias'),
('postulantes.ver','Consultar postulantes y currículos'),
('postulantes.gestionar','Registrar postulantes y cargar currículos'),
('seleccion.evaluar','Ejecutar el análisis y registrar evaluaciones humanas'),
('seleccion.decidir','Cambiar el estado de una postulación'),
('portal.ciudadano','Usar el portal ciudadano'),
('portal.postulante','Usar el portal de postulantes');

-- Administrador general: todos los permisos
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permisos p
WHERE r.codigo = 'administrador_general';

-- Administrador municipal
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'administrador_municipal'
  AND p.codigo NOT IN ('portal.ciudadano','portal.postulante');

-- Jefe de área
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'jefe_area'
  AND p.codigo IN ('panel.ver','notificaciones.ver','ciudadanos.ver','tramites.ver','tramites.editar',
    'tramites.priorizar','tramites.asignar','documentos.ver','documentos.descargar','predicciones.ver',
    'areas.ver','reportes.ver');

-- Personal administrativo
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'personal_administrativo'
  AND p.codigo IN ('panel.ver','notificaciones.ver','ciudadanos.ver','ciudadanos.gestionar','tramites.ver',
    'tramites.crear','tramites.editar','documentos.ver','documentos.subir','documentos.descargar','areas.ver');

-- Especialista de trámites
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'especialista_tramites'
  AND p.codigo IN ('panel.ver','notificaciones.ver','ciudadanos.ver','tramites.ver','tramites.editar',
    'tramites.priorizar','documentos.ver','documentos.subir','documentos.descargar','predicciones.ver');

-- Responsable de RR. HH.
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'responsable_rrhh'
  AND p.codigo IN ('panel.ver','notificaciones.ver','convocatorias.ver','convocatorias.gestionar',
    'postulantes.ver','postulantes.gestionar','seleccion.evaluar','seleccion.decidir','reportes.ver','areas.ver');

-- Evaluador de currículos
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'evaluador_curriculos'
  AND p.codigo IN ('panel.ver','notificaciones.ver','convocatorias.ver','postulantes.ver','seleccion.evaluar');

-- Ciudadano y postulante (portales)
INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'ciudadano' AND p.codigo IN ('portal.ciudadano','notificaciones.ver');

INSERT IGNORE INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id FROM roles r JOIN permisos p
WHERE r.codigo = 'postulante' AND p.codigo IN ('portal.postulante','notificaciones.ver');

-- Áreas
INSERT IGNORE INTO areas (nombre, sigla, descripcion, capacidad_diaria) VALUES
('Mesa de Partes','MDP','Recepción y registro de documentos',40),
('Registro Civil','RCV','Actas, constancias y registros',25),
('Obras y Desarrollo Urbano','ODU','Licencias de edificación y conformidad de obra',12),
('Rentas y Tributación','RTR','Impuesto predial, arbitrios y fraccionamientos',20),
('Licencias y Comercio','LYC','Licencias de funcionamiento y comercio ambulatorio',15),
('Servicios Sociales','SSO','Programas sociales y atención a población vulnerable',15),
('Gestión de Talento Humano','GTH','Convocatorias y selección de personal',10),
('Secretaría General','SGE','Acceso a la información y trámite documentario',20);

-- Categorías de trámites (plazo en días hábiles referenciales)
INSERT IGNORE INTO categorias_tramites (nombre, descripcion, area_id, plazo_dias, complejidad_base, documentos_requeridos)
SELECT x.nombre, x.descripcion, a.id, x.plazo, x.comp, x.docs FROM (
  SELECT 'Solicitud de acceso a la información' AS nombre, 'Pedido de información pública' AS descripcion, 'SGE' AS sigla, 10 AS plazo, 1 AS comp, 1 AS docs UNION ALL
  SELECT 'Constancia de no adeudo','Certificación de no mantener deudas tributarias','RTR',5,1,2 UNION ALL
  SELECT 'Fraccionamiento de deuda tributaria','Solicitud de pago fraccionado','RTR',15,3,3 UNION ALL
  SELECT 'Licencia de funcionamiento','Autorización para operar un establecimiento','LYC',15,3,4 UNION ALL
  SELECT 'Autorización de comercio ambulatorio','Permiso para venta en vía pública','LYC',20,2,3 UNION ALL
  SELECT 'Licencia de edificación','Permiso de construcción o ampliación','ODU',30,5,6 UNION ALL
  SELECT 'Certificado de conformidad de obra','Verificación final de obra','ODU',25,4,5 UNION ALL
  SELECT 'Copia certificada de acta','Copia certificada de acta de nacimiento, matrimonio o defunción','RCV',5,1,1 UNION ALL
  SELECT 'Rectificación de partida','Corrección administrativa de datos','RCV',20,4,4 UNION ALL
  SELECT 'Inscripción en programa social','Empadronamiento en programa de apoyo','SSO',12,2,3 UNION ALL
  SELECT 'Queja o reclamo ciudadano','Reclamo por servicio municipal','MDP',10,2,1
) x JOIN areas a ON a.sigla = x.sigla;

-- Catálogo de habilidades (el motor de ML usa el mismo diccionario)
INSERT IGNORE INTO habilidades (nombre, categoria) VALUES
('Microsoft Excel','herramienta'),('Microsoft Word','herramienta'),('Microsoft Office','herramienta'),
('SQL','tecnica'),('Python','tecnica'),('Gestión documental','tecnica'),('Atención al ciudadano','tecnica'),
('Redacción administrativa','tecnica'),('Contrataciones del Estado','tecnica'),('SIAF','herramienta'),
('SEACE','herramienta'),('Contabilidad gubernamental','tecnica'),('Presupuesto público','tecnica'),
('Derecho administrativo','tecnica'),('AutoCAD','herramienta'),('Topografía','tecnica'),
('Supervisión de obras','tecnica'),('Gestión de proyectos','tecnica'),('Trabajo en equipo','blanda'),
('Liderazgo','blanda'),('Comunicación efectiva','blanda'),('Resolución de problemas','blanda'),
('Archivística','tecnica'),('Trabajo social','tecnica'),('Recursos humanos','tecnica'),
('Gestión tributaria','tecnica'),('Análisis de datos','tecnica'),('JavaScript','tecnica'),
('Soporte técnico','tecnica'),('Redes','tecnica'),('Inglés','idioma'),('Quechua','idioma'),
('Planeamiento estratégico','tecnica'),('Gestión pública','tecnica');

-- Parámetros institucionales y de notificaciones
INSERT IGNORE INTO configuracion (clave, valor, descripcion) VALUES
('institucion.nombre','Municipalidad (configurable)','Nombre de la institución mostrado en el sistema'),
('institucion.eslogan','Gestión municipal transparente','Eslogan institucional'),
('plazos.dias_alerta_vencimiento','3','Días antes del vencimiento para alertar'),
('notificaciones.correo_activo','false','Habilita el envío real de correos (requiere SMTP)'),
('notificaciones.interna_activa','true','Habilita notificaciones internas'),
('ml.umbral_riesgo_retraso','0.6','Riesgo sobre el cual se marca un trámite como en riesgo'),
('ml.minimo_filas_historicas','150','Mínimo de trámites finalizados para entrenar con datos reales'),
('seleccion.umbral_preseleccion','60','Coincidencia mínima sugerida para revisar a un postulante');
