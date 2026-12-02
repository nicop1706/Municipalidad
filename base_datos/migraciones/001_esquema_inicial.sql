-- Migración 001: esquema inicial (idéntico a esquema.sql; idempotente)
-- =====================================================================
-- Municipalidad de Yau - Esquema relacional MySQL 8
-- Sistema de Gestión Documental, Trámites y Selección de Currículos
-- Todas las sentencias son idempotentes (IF NOT EXISTS).
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- SEGURIDAD: roles, permisos, usuarios
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(40) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  descripcion VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permisos (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(60) NOT NULL,
  descripcion VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_permisos_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roles_permisos (
  rol_id TINYINT UNSIGNED NOT NULL,
  permiso_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (rol_id, permiso_id),
  CONSTRAINT fk_rp_rol FOREIGN KEY (rol_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permiso FOREIGN KEY (permiso_id) REFERENCES permisos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  correo VARCHAR(160) NOT NULL,
  contrasena_hash VARCHAR(255) NOT NULL,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  intentos_fallidos TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bloqueado_hasta DATETIME NULL,
  ultimo_acceso DATETIME NULL,
  version_sesion INT UNSIGNED NOT NULL DEFAULT 0,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_correo (correo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios_roles (
  usuario_id INT UNSIGNED NOT NULL,
  rol_id TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (usuario_id, rol_id),
  CONSTRAINT fk_ur_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_rol FOREIGN KEY (rol_id) REFERENCES roles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tokens_recuperacion (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expira_en DATETIME NOT NULL,
  usado TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tr_token (token_hash),
  CONSTRAINT fk_tr_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- ESTRUCTURA MUNICIPAL
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS areas (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  sigla VARCHAR(12) NOT NULL,
  descripcion VARCHAR(255) NULL,
  jefe_usuario_id INT UNSIGNED NULL,
  capacidad_diaria SMALLINT UNSIGNED NOT NULL DEFAULT 20,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_areas_nombre (nombre),
  UNIQUE KEY uq_areas_sigla (sigla),
  CONSTRAINT fk_areas_jefe FOREIGN KEY (jefe_usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trabajadores (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NULL,
  area_id SMALLINT UNSIGNED NOT NULL,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  documento_identidad VARCHAR(15) NOT NULL,
  cargo VARCHAR(100) NOT NULL,
  correo VARCHAR(160) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_trab_doc (documento_identidad),
  KEY idx_trab_area (area_id),
  CONSTRAINT fk_trab_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL,
  CONSTRAINT fk_trab_area FOREIGN KEY (area_id) REFERENCES areas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ciudadanos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NULL,
  tipo_documento ENUM('DNI','CE','PASAPORTE','RUC') NOT NULL DEFAULT 'DNI',
  numero_documento VARCHAR(15) NOT NULL,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  correo VARCHAR(160) NULL,
  telefono VARCHAR(20) NULL,
  direccion VARCHAR(255) NULL,
  consentimiento_datos TINYINT(1) NOT NULL DEFAULT 0,
  fecha_consentimiento DATETIME NULL,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ciud_doc (tipo_documento, numero_documento),
  KEY idx_ciud_apellidos (apellidos),
  CONSTRAINT fk_ciud_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- TRÁMITES
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categorias_tramites (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(255) NULL,
  area_id SMALLINT UNSIGNED NOT NULL,
  plazo_dias SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  complejidad_base TINYINT UNSIGNED NOT NULL DEFAULT 2,
  documentos_requeridos TINYINT UNSIGNED NOT NULL DEFAULT 2,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cat_nombre (nombre),
  CONSTRAINT fk_cat_area FOREIGN KEY (area_id) REFERENCES areas (id),
  CONSTRAINT ck_cat_complejidad CHECK (complejidad_base BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tramites (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(24) NOT NULL,
  codigo_seguimiento CHAR(12) NOT NULL,
  ciudadano_id INT UNSIGNED NOT NULL,
  categoria_id SMALLINT UNSIGNED NOT NULL,
  area_id SMALLINT UNSIGNED NOT NULL,
  trabajador_id INT UNSIGNED NULL,
  asunto VARCHAR(200) NOT NULL,
  descripcion TEXT NULL,
  estado ENUM('registrado','pendiente_revision','en_evaluacion','observado','pendiente_subsanacion','aprobado','rechazado','finalizado') NOT NULL DEFAULT 'registrado',
  prioridad ENUM('baja','media','alta','critica') NOT NULL DEFAULT 'media',
  prioridad_manual TINYINT(1) NOT NULL DEFAULT 0,
  justificacion_prioridad VARCHAR(500) NULL,
  complejidad TINYINT UNSIGNED NOT NULL DEFAULT 2,
  fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_limite DATE NOT NULL,
  fecha_finalizacion DATETIME NULL,
  observaciones TEXT NULL,
  anulado TINYINT(1) NOT NULL DEFAULT 0,
  motivo_anulacion VARCHAR(500) NULL,
  creado_por INT UNSIGNED NULL,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tram_codigo (codigo),
  UNIQUE KEY uq_tram_seguimiento (codigo_seguimiento),
  KEY idx_tram_estado (estado),
  KEY idx_tram_prioridad (prioridad),
  KEY idx_tram_area (area_id),
  KEY idx_tram_ciudadano (ciudadano_id),
  KEY idx_tram_fecha (fecha_registro),
  CONSTRAINT fk_tram_ciudadano FOREIGN KEY (ciudadano_id) REFERENCES ciudadanos (id),
  CONSTRAINT fk_tram_categoria FOREIGN KEY (categoria_id) REFERENCES categorias_tramites (id),
  CONSTRAINT fk_tram_area FOREIGN KEY (area_id) REFERENCES areas (id),
  CONSTRAINT fk_tram_trabajador FOREIGN KEY (trabajador_id) REFERENCES trabajadores (id) ON DELETE SET NULL,
  CONSTRAINT fk_tram_creado FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE SET NULL,
  CONSTRAINT ck_tram_complejidad CHECK (complejidad BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS historial_tramites (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tramite_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  accion VARCHAR(60) NOT NULL,
  estado_anterior VARCHAR(30) NULL,
  estado_nuevo VARCHAR(30) NULL,
  detalle VARCHAR(500) NULL,
  visible_ciudadano TINYINT(1) NOT NULL DEFAULT 1,
  fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ht_tramite (tramite_id, fecha),
  CONSTRAINT fk_ht_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE CASCADE,
  CONSTRAINT fk_ht_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS asignaciones (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tramite_id INT UNSIGNED NOT NULL,
  trabajador_id INT UNSIGNED NOT NULL,
  asignado_por INT UNSIGNED NULL,
  motivo VARCHAR(255) NULL,
  vigente TINYINT(1) NOT NULL DEFAULT 1,
  fecha_asignacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_asig_trabajador (trabajador_id, vigente),
  CONSTRAINT fk_asig_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE CASCADE,
  CONSTRAINT fk_asig_trabajador FOREIGN KEY (trabajador_id) REFERENCES trabajadores (id),
  CONSTRAINT fk_asig_por FOREIGN KEY (asignado_por) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- DOCUMENTOS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documentos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tramite_id INT UNSIGNED NULL,
  tipo_documento VARCHAR(60) NOT NULL DEFAULT 'sin_clasificar',
  clasificacion_automatica VARCHAR(60) NULL,
  nombre_original VARCHAR(255) NOT NULL,
  nombre_almacenado VARCHAR(255) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  version SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  documento_origen_id INT UNSIGNED NULL,
  texto_extraido LONGTEXT NULL,
  usado_ocr TINYINT(1) NOT NULL DEFAULT 0,
  observado TINYINT(1) NOT NULL DEFAULT 0,
  observacion VARCHAR(500) NULL,
  visible_ciudadano TINYINT(1) NOT NULL DEFAULT 1,
  subido_por INT UNSIGNED NULL,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_doc_tramite (tramite_id),
  KEY idx_doc_hash (hash_sha256),
  FULLTEXT KEY ft_doc_texto (nombre_original, texto_extraido),
  CONSTRAINT fk_doc_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE SET NULL,
  CONSTRAINT fk_doc_origen FOREIGN KEY (documento_origen_id) REFERENCES documentos (id) ON DELETE SET NULL,
  CONSTRAINT fk_doc_subido FOREIGN KEY (subido_por) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- NOTIFICACIONES, AUDITORÍA, CONFIGURACIÓN
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notificaciones (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NULL,
  destinatario_correo VARCHAR(160) NULL,
  tramite_id INT UNSIGNED NULL,
  evento VARCHAR(60) NOT NULL,
  titulo VARCHAR(160) NOT NULL,
  mensaje VARCHAR(500) NOT NULL,
  canal ENUM('interna','correo','portal') NOT NULL DEFAULT 'interna',
  estado_envio ENUM('pendiente','enviado','fallido','omitido') NOT NULL DEFAULT 'pendiente',
  detalle_envio VARCHAR(500) NULL,
  leida TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_not_usuario (usuario_id, leida, creado_en),
  CONSTRAINT fk_not_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT fk_not_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auditoria (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NULL,
  usuario_correo VARCHAR(160) NULL,
  accion VARCHAR(60) NOT NULL,
  entidad VARCHAR(60) NOT NULL,
  entidad_id VARCHAR(40) NULL,
  cambios JSON NULL,
  direccion_ip VARCHAR(45) NULL,
  fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_aud_fecha (fecha),
  KEY idx_aud_entidad (entidad, entidad_id),
  KEY idx_aud_usuario (usuario_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS configuracion (
  clave VARCHAR(80) NOT NULL,
  valor VARCHAR(500) NOT NULL,
  descripcion VARCHAR(255) NULL,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS encuestas_satisfaccion (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tramite_id INT UNSIGNED NOT NULL,
  puntaje TINYINT UNSIGNED NOT NULL,
  comentario VARCHAR(500) NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enc_tramite (tramite_id),
  CONSTRAINT fk_enc_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE CASCADE,
  CONSTRAINT ck_enc_puntaje CHECK (puntaje BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- MACHINE LEARNING (trámites)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS modelos_ml (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(60) NOT NULL,
  version VARCHAR(40) NOT NULL,
  algoritmo VARCHAR(80) NOT NULL,
  origen_datos ENUM('historico_real','sintetico_demostracion','no_aplica') NOT NULL,
  filas_entrenamiento INT UNSIGNED NOT NULL DEFAULT 0,
  metricas JSON NULL,
  activo TINYINT(1) NOT NULL DEFAULT 0,
  entrenado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_mod_nombre (nombre, activo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS predicciones_ml (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tramite_id INT UNSIGNED NOT NULL,
  modelo_id INT UNSIGNED NULL,
  dias_estimados DECIMAL(6,1) NULL,
  prioridad_sugerida ENUM('baja','media','alta','critica') NULL,
  riesgo_retraso DECIMAL(4,3) NULL,
  es_anomalia TINYINT(1) NOT NULL DEFAULT 0,
  motivos_anomalia JSON NULL,
  explicacion JSON NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pred_tramite (tramite_id, creado_en),
  CONSTRAINT fk_pred_tramite FOREIGN KEY (tramite_id) REFERENCES tramites (id) ON DELETE CASCADE,
  CONSTRAINT fk_pred_modelo FOREIGN KEY (modelo_id) REFERENCES modelos_ml (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- SELECCIÓN DE PERSONAL
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS convocatorias (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  puesto VARCHAR(140) NOT NULL,
  area_id SMALLINT UNSIGNED NULL,
  descripcion TEXT NULL,
  formacion_requerida VARCHAR(255) NULL,
  anios_experiencia_minimos TINYINT UNSIGNED NOT NULL DEFAULT 0,
  vacantes TINYINT UNSIGNED NOT NULL DEFAULT 1,
  estado ENUM('borrador','publicada','cerrada') NOT NULL DEFAULT 'borrador',
  fecha_inicio DATE NOT NULL,
  fecha_cierre DATE NOT NULL,
  creado_por INT UNSIGNED NULL,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_conv_codigo (codigo),
  KEY idx_conv_estado (estado),
  CONSTRAINT fk_conv_area FOREIGN KEY (area_id) REFERENCES areas (id) ON DELETE SET NULL,
  CONSTRAINT fk_conv_creado FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS habilidades (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(80) NOT NULL,
  categoria ENUM('tecnica','blanda','herramienta','idioma','certificacion') NOT NULL DEFAULT 'tecnica',
  PRIMARY KEY (id),
  UNIQUE KEY uq_hab_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS requisitos_convocatoria (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  convocatoria_id INT UNSIGNED NOT NULL,
  tipo ENUM('formacion','experiencia','conocimiento','habilidad','certificacion','idioma') NOT NULL,
  descripcion VARCHAR(255) NOT NULL,
  obligatorio TINYINT(1) NOT NULL DEFAULT 1,
  peso TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_req_conv (convocatoria_id),
  CONSTRAINT fk_req_conv FOREIGN KEY (convocatoria_id) REFERENCES convocatorias (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS postulantes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id INT UNSIGNED NULL,
  tipo_documento ENUM('DNI','CE','PASAPORTE') NOT NULL DEFAULT 'DNI',
  numero_documento VARCHAR(15) NOT NULL,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  correo VARCHAR(160) NOT NULL,
  telefono VARCHAR(20) NULL,
  consentimiento_datos TINYINT(1) NOT NULL DEFAULT 0,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_post_doc (tipo_documento, numero_documento),
  CONSTRAINT fk_post_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS curriculos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  postulante_id INT UNSIGNED NOT NULL,
  convocatoria_id INT UNSIGNED NOT NULL,
  nombre_original VARCHAR(255) NOT NULL,
  nombre_almacenado VARCHAR(255) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  texto_extraido LONGTEXT NULL,
  usado_ocr TINYINT(1) NOT NULL DEFAULT 0,
  datos_extraidos JSON NULL,
  estado_procesamiento ENUM('pendiente','procesado','error') NOT NULL DEFAULT 'pendiente',
  error_procesamiento VARCHAR(500) NULL,
  es_sintetico TINYINT(1) NOT NULL DEFAULT 0,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_cv_conv (convocatoria_id),
  KEY idx_cv_hash (hash_sha256),
  CONSTRAINT fk_cv_postulante FOREIGN KEY (postulante_id) REFERENCES postulantes (id) ON DELETE CASCADE,
  CONSTRAINT fk_cv_conv FOREIGN KEY (convocatoria_id) REFERENCES convocatorias (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS postulaciones (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  postulante_id INT UNSIGNED NOT NULL,
  convocatoria_id INT UNSIGNED NOT NULL,
  curriculo_id INT UNSIGNED NULL,
  estado ENUM('postulado','en_revision','en_evaluacion','preseleccionado','entrevista','seleccionado','no_seleccionado') NOT NULL DEFAULT 'postulado',
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_postulacion (postulante_id, convocatoria_id),
  KEY idx_pl_conv_estado (convocatoria_id, estado),
  CONSTRAINT fk_pl_postulante FOREIGN KEY (postulante_id) REFERENCES postulantes (id) ON DELETE CASCADE,
  CONSTRAINT fk_pl_conv FOREIGN KEY (convocatoria_id) REFERENCES convocatorias (id) ON DELETE CASCADE,
  CONSTRAINT fk_pl_cv FOREIGN KEY (curriculo_id) REFERENCES curriculos (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS postulante_habilidades (
  postulante_id INT UNSIGNED NOT NULL,
  habilidad_id INT UNSIGNED NOT NULL,
  origen ENUM('extraida','declarada') NOT NULL DEFAULT 'extraida',
  PRIMARY KEY (postulante_id, habilidad_id),
  CONSTRAINT fk_ph_postulante FOREIGN KEY (postulante_id) REFERENCES postulantes (id) ON DELETE CASCADE,
  CONSTRAINT fk_ph_habilidad FOREIGN KEY (habilidad_id) REFERENCES habilidades (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Resultado algorítmico (nunca es una decisión de contratación)
CREATE TABLE IF NOT EXISTS resultados_ml (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  curriculo_id INT UNSIGNED NOT NULL,
  convocatoria_id INT UNSIGNED NOT NULL,
  porcentaje_coincidencia DECIMAL(5,2) NOT NULL,
  similitud_tfidf DECIMAL(5,4) NOT NULL,
  formacion_encontrada VARCHAR(500) NULL,
  anios_experiencia_detectados DECIMAL(4,1) NULL,
  habilidades_identificadas JSON NULL,
  requisitos_cumplidos JSON NULL,
  requisitos_pendientes JSON NULL,
  perfil_clasificado VARCHAR(80) NULL,
  justificacion TEXT NULL,
  version_metodo VARCHAR(40) NOT NULL DEFAULT 'tfidf-coseno-v1',
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_res_cv_conv (curriculo_id, convocatoria_id),
  KEY idx_res_conv (convocatoria_id, porcentaje_coincidencia),
  CONSTRAINT fk_res_cv FOREIGN KEY (curriculo_id) REFERENCES curriculos (id) ON DELETE CASCADE,
  CONSTRAINT fk_res_conv FOREIGN KEY (convocatoria_id) REFERENCES convocatorias (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Evaluación humana
CREATE TABLE IF NOT EXISTS evaluaciones_curriculos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  postulacion_id INT UNSIGNED NOT NULL,
  evaluador_id INT UNSIGNED NULL,
  puntaje TINYINT UNSIGNED NULL,
  recomendacion ENUM('avanza','no_avanza','pendiente') NOT NULL DEFAULT 'pendiente',
  observaciones TEXT NULL,
  creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ev_postulacion (postulacion_id),
  CONSTRAINT fk_ev_postulacion FOREIGN KEY (postulacion_id) REFERENCES postulaciones (id) ON DELETE CASCADE,
  CONSTRAINT fk_ev_evaluador FOREIGN KEY (evaluador_id) REFERENCES usuarios (id) ON DELETE SET NULL,
  CONSTRAINT ck_ev_puntaje CHECK (puntaje IS NULL OR puntaje BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS entrevistas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  postulacion_id INT UNSIGNED NOT NULL,
  entrevistador_id INT UNSIGNED NULL,
  fecha_hora DATETIME NOT NULL,
  lugar VARCHAR(160) NULL,
  resultado ENUM('pendiente','favorable','desfavorable') NOT NULL DEFAULT 'pendiente',
  observaciones TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_entr_postulacion (postulacion_id),
  CONSTRAINT fk_entr_postulacion FOREIGN KEY (postulacion_id) REFERENCES postulaciones (id) ON DELETE CASCADE,
  CONSTRAINT fk_entr_entrevistador FOREIGN KEY (entrevistador_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS historial_seleccion (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  postulacion_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NULL,
  estado_anterior VARCHAR(30) NULL,
  estado_nuevo VARCHAR(30) NOT NULL,
  observacion VARCHAR(500) NULL,
  fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_hs_postulacion (postulacion_id, fecha),
  CONSTRAINT fk_hs_postulacion FOREIGN KEY (postulacion_id) REFERENCES postulaciones (id) ON DELETE CASCADE,
  CONSTRAINT fk_hs_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS migraciones_aplicadas (
  nombre VARCHAR(120) NOT NULL,
  aplicada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
