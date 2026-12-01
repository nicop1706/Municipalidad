import { PoolConnection } from 'mysql2/promise';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { EstadoTramite, Prioridad, UsuarioAutenticado } from '../tipos';
import { ErrorHttp, conflicto, noEncontrado, prohibido } from '../utilidades/errores';
import { aFechaSql, formatearCodigoTramite, generarCodigoSeguimiento, sumarDias } from '../utilidades/codigos';
import { notificarTramite } from './notificaciones.servicio';
import { tieneAlcanceDeArea } from '../middleware/autenticacion';
import { ml } from './ml.cliente';

/** Transiciones de estado permitidas (flujo de trámites). */
export const TRANSICIONES: Record<EstadoTramite, EstadoTramite[]> = {
  registrado: ['pendiente_revision', 'en_evaluacion', 'observado', 'rechazado'],
  pendiente_revision: ['en_evaluacion', 'observado', 'rechazado'],
  en_evaluacion: ['observado', 'aprobado', 'rechazado'],
  observado: ['pendiente_subsanacion', 'rechazado'],
  pendiente_subsanacion: ['en_evaluacion', 'observado', 'rechazado'],
  aprobado: ['finalizado'],
  rechazado: ['finalizado'],
  finalizado: [],
};

export const ETIQUETAS_ESTADO: Record<EstadoTramite, string> = {
  registrado: 'Registrado',
  pendiente_revision: 'Pendiente de revisión',
  en_evaluacion: 'En evaluación',
  observado: 'Observado',
  pendiente_subsanacion: 'Pendiente de subsanación',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  finalizado: 'Finalizado',
};

export function transicionPermitida(desde: EstadoTramite, hacia: EstadoTramite): boolean {
  return TRANSICIONES[desde]?.includes(hacia) ?? false;
}

/** Fragmento SQL que limita los trámites visibles según el alcance del usuario. */
export function filtroAlcance(usuario: UsuarioAutenticado, alias = 't'): { sql: string; parametros: unknown[] } {
  if (tieneAlcanceDeArea(usuario)) return { sql: ` AND ${alias}.area_id = ?`, parametros: [usuario.areaId] };
  return { sql: '', parametros: [] };
}

export async function verificarAccesoTramite(usuario: UsuarioAutenticado, tramiteId: number) {
  const tramite = await consultarUno<any>('SELECT * FROM tramites WHERE id = ?', [tramiteId]);
  if (!tramite) throw noEncontrado('Trámite');
  if (tieneAlcanceDeArea(usuario) && tramite.area_id !== usuario.areaId) {
    throw prohibido('El trámite pertenece a otra área');
  }
  return tramite;
}

export async function elegirTrabajadorMenosCargado(areaId: number, conexion?: PoolConnection): Promise<number | null> {
  const fila = await consultarUno<{ id: number }>(
    `SELECT w.id
       FROM trabajadores w
       LEFT JOIN tramites t ON t.trabajador_id = w.id AND t.estado <> 'finalizado' AND t.anulado = 0
      WHERE w.area_id = ? AND w.activo = 1
      GROUP BY w.id
      ORDER BY COUNT(t.id) ASC, w.id ASC
      LIMIT 1`,
    [areaId],
    conexion,
  );
  return fila?.id ?? null;
}

export async function registrarHistorial(
  conexion: PoolConnection | undefined,
  tramiteId: number,
  usuarioId: number | null,
  accion: string,
  detalle: string | null,
  estadoAnterior: string | null = null,
  estadoNuevo: string | null = null,
  visibleCiudadano = true,
) {
  await ejecutar(
    `INSERT INTO historial_tramites (tramite_id, usuario_id, accion, estado_anterior, estado_nuevo, detalle, visible_ciudadano)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tramiteId, usuarioId, accion, estadoAnterior, estadoNuevo, detalle?.slice(0, 500) ?? null, visibleCiudadano ? 1 : 0],
    conexion,
  );
}

export interface DatosNuevoTramite {
  ciudadano_id: number;
  categoria_id: number;
  asunto: string;
  descripcion?: string | null;
  complejidad?: number;
  fecha_limite?: string;
  es_sintetico?: boolean;
}

export async function crearTramite(datos: DatosNuevoTramite, usuarioId: number | null, desdePortal = false) {
  const ciudadano = await consultarUno<any>('SELECT id FROM ciudadanos WHERE id = ?', [datos.ciudadano_id]);
  if (!ciudadano) throw noEncontrado('Ciudadano');
  const categoria = await consultarUno<any>('SELECT * FROM categorias_tramites WHERE id = ? AND activa = 1', [datos.categoria_id]);
  if (!categoria) throw new ErrorHttp(400, 'La categoría de trámite no existe o está inactiva');

  const ahora = new Date();
  const fechaLimite = datos.fecha_limite ?? aFechaSql(sumarDias(ahora, categoria.plazo_dias));
  if (fechaLimite < aFechaSql(ahora)) throw new ErrorHttp(400, 'La fecha límite no puede ser anterior a hoy');
  const complejidad = datos.complejidad ?? categoria.complejidad_base;

  const resultado = await transaccion(async (conexion) => {
    const trabajadorId = await elegirTrabajadorMenosCargado(categoria.area_id, conexion);
    const provisional = `TMP-${generarCodigoSeguimiento()}`;
    const r = await ejecutar(
      `INSERT INTO tramites (codigo, codigo_seguimiento, ciudadano_id, categoria_id, area_id, trabajador_id, asunto, descripcion,
                             estado, complejidad, fecha_registro, fecha_limite, creado_por, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'registrado', ?, UTC_TIMESTAMP(), ?, ?, ?)`,
      [provisional, generarCodigoSeguimiento(), datos.ciudadano_id, datos.categoria_id, categoria.area_id, trabajadorId, datos.asunto, datos.descripcion ?? null, complejidad, fechaLimite, usuarioId, datos.es_sintetico ? 1 : 0],
      conexion,
    );
    const codigo = formatearCodigoTramite(r.insertId, ahora);
    await ejecutar('UPDATE tramites SET codigo = ? WHERE id = ?', [codigo, r.insertId], conexion);
    await registrarHistorial(conexion, r.insertId, usuarioId, 'registro', desdePortal ? 'Solicitud presentada desde el portal ciudadano' : 'Solicitud registrada', null, 'registrado');
    if (trabajadorId) {
      await ejecutar('INSERT INTO asignaciones (tramite_id, trabajador_id, asignado_por, motivo) VALUES (?, ?, ?, ?)', [r.insertId, trabajadorId, usuarioId, 'Asignación automática por menor carga de trabajo'], conexion);
      await registrarHistorial(conexion, r.insertId, usuarioId, 'asignacion', 'Asignación automática por menor carga de trabajo', null, null, false);
    }
    const seguimiento = await consultarUno<{ codigo_seguimiento: string }>('SELECT codigo_seguimiento FROM tramites WHERE id = ?', [r.insertId], conexion);
    return { id: r.insertId, codigo, codigo_seguimiento: seguimiento!.codigo_seguimiento };
  });

  if (!datos.es_sintetico) {
    await notificarTramite(resultado.id, {
      evento: 'solicitud_registrada',
      titulo: `Solicitud registrada: ${resultado.codigo}`,
      mensaje: `Su solicitud "${datos.asunto}" fue registrada con el código ${resultado.codigo}. Código de seguimiento: ${resultado.codigo_seguimiento}.`,
    });
    // La predicción es un apoyo: si el motor de ML no está disponible, el registro no se bloquea.
    ejecutarPredicciones([resultado.id]).catch((e) => console.warn('[predicción] no disponible al registrar:', e?.message ?? e));
  }
  return resultado;
}

export async function cambiarEstado(tramiteId: number, nuevoEstado: EstadoTramite, observacion: string | null, usuario: UsuarioAutenticado | null) {
  const tramite = await consultarUno<any>('SELECT * FROM tramites WHERE id = ?', [tramiteId]);
  if (!tramite) throw noEncontrado('Trámite');
  if (tramite.anulado) throw conflicto('El trámite está anulado y no admite cambios de estado');
  const actual = tramite.estado as EstadoTramite;
  if (!transicionPermitida(actual, nuevoEstado)) {
    throw new ErrorHttp(400, `No se puede pasar de "${ETIQUETAS_ESTADO[actual]}" a "${ETIQUETAS_ESTADO[nuevoEstado]}". Estados permitidos: ${TRANSICIONES[actual].map((e) => ETIQUETAS_ESTADO[e]).join(', ') || 'ninguno'}`);
  }
  if (['observado', 'rechazado'].includes(nuevoEstado) && (!observacion || observacion.trim().length < 5)) {
    throw new ErrorHttp(400, 'Debe registrar una observación o motivo (mínimo 5 caracteres) para este estado');
  }
  await transaccion(async (conexion) => {
    await ejecutar(
      `UPDATE tramites SET estado = ?, observaciones = COALESCE(?, observaciones),
              fecha_finalizacion = IF(? = 'finalizado', UTC_TIMESTAMP(), fecha_finalizacion) WHERE id = ?`,
      [nuevoEstado, observacion, nuevoEstado, tramiteId],
      conexion,
    );
    await registrarHistorial(conexion, tramiteId, usuario?.id ?? null, 'cambio_estado', observacion, actual, nuevoEstado);
  });
  const evento = nuevoEstado === 'observado' ? 'documento_observado' : nuevoEstado === 'finalizado' ? 'solicitud_finalizada' : 'cambio_estado';
  await notificarTramite(tramiteId, {
    evento,
    titulo: `${tramite.codigo}: ${ETIQUETAS_ESTADO[nuevoEstado]}`,
    mensaje: `Su trámite ${tramite.codigo} cambió a "${ETIQUETAS_ESTADO[nuevoEstado]}".${observacion ? ` Observación: ${observacion}` : ''}`,
  });
  return { estado_anterior: actual, estado_nuevo: nuevoEstado };
}

// ---------------------------------------------------------------------
// Características para el motor de ML
// ---------------------------------------------------------------------
export async function construirCaracteristicas(tramiteIds: number[]) {
  if (!tramiteIds.length) return [];
  const filas = await consultar<any>(
    `SELECT t.id, t.categoria_id, t.area_id, t.ciudadano_id, t.complejidad, t.estado, t.asunto, t.descripcion,
            t.fecha_registro, t.fecha_limite, t.fecha_finalizacion,
            (SELECT COUNT(*) FROM documentos d WHERE d.tramite_id = t.id) AS num_documentos,
            (SELECT COUNT(*) FROM tramites x WHERE x.area_id = t.area_id AND x.estado <> 'finalizado' AND x.anulado = 0) AS carga_area,
            (SELECT AVG(DATEDIFF(f.fecha_finalizacion, f.fecha_registro)) FROM tramites f
              WHERE f.categoria_id = t.categoria_id AND f.estado = 'finalizado' AND f.anulado = 0 AND f.id <> t.id) AS historial_categoria_dias,
            (SELECT COUNT(*) FROM historial_tramites h WHERE h.tramite_id = t.id AND h.estado_nuevo = 'observado') AS observaciones_previas
       FROM tramites t
      WHERE t.id IN (?) AND t.anulado = 0`,
    [tramiteIds],
  );
  const ahora = Date.now();
  const resultado = [];
  for (const f of filas) {
    const registro = new Date(f.fecha_registro).getTime();
    const limite = new Date(`${new Date(f.fecha_limite).toISOString().slice(0, 10)}T23:59:59Z`).getTime();
    const fin = f.fecha_finalizacion ? new Date(f.fecha_finalizacion).getTime() : null;
    const vecinos = await consultar<any>(
      `SELECT id, CONCAT(asunto, ' ', COALESCE(descripcion, '')) AS texto FROM tramites
        WHERE ciudadano_id = ? AND categoria_id = ? AND id <> ? AND anulado = 0
          AND ABS(DATEDIFF(fecha_registro, ?)) <= 15
        ORDER BY ABS(TIMESTAMPDIFF(SECOND, fecha_registro, ?)) ASC, id DESC LIMIT 30`,
      [f.ciudadano_id, f.categoria_id, f.id, f.fecha_registro, f.fecha_registro],
    );
    resultado.push({
      tramite_id: f.id,
      categoria_id: f.categoria_id,
      area_id: f.area_id,
      ciudadano_id: f.ciudadano_id,
      complejidad: f.complejidad,
      num_documentos: Number(f.num_documentos),
      carga_area: Number(f.carga_area),
      historial_categoria_dias: f.historial_categoria_dias === null ? null : Number(f.historial_categoria_dias),
      antiguedad_dias: ((fin ?? ahora) - registro) / 86_400_000,
      dias_restantes: (limite - (fin ?? ahora)) / 86_400_000,
      plazo_total_dias: (limite - registro) / 86_400_000,
      observaciones_previas: Number(f.observaciones_previas),
      estado: f.estado,
      texto: `${f.asunto} ${f.descripcion ?? ''}`.trim(),
      vecinos,
      duracion_real_dias: fin ? (fin - registro) / 86_400_000 : null,
    });
  }
  return resultado;
}

export async function ejecutarPredicciones(tramiteIds: number[]) {
  const caracteristicas = await construirCaracteristicas(tramiteIds);
  if (!caracteristicas.length) return { procesados: 0, modelo: null };
  const respuesta = await ml.predecirLote(caracteristicas);
  const modelo = await consultarUno<{ id: number }>("SELECT id FROM modelos_ml WHERE nombre = 'tiempo_atencion' AND activo = 1 ORDER BY id DESC LIMIT 1");
  for (const p of respuesta.predicciones) {
    await ejecutar(
      `INSERT INTO predicciones_ml (tramite_id, modelo_id, dias_estimados, prioridad_sugerida, riesgo_retraso, es_anomalia, motivos_anomalia, explicacion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.tramite_id, modelo?.id ?? null, p.dias_estimados, p.prioridad_sugerida, p.riesgo_retraso, p.es_anomalia ? 1 : 0, JSON.stringify(p.motivos_anomalia ?? []), JSON.stringify(p.explicacion ?? {})],
    );
    const tramite = await consultarUno<any>('SELECT estado, prioridad, prioridad_manual FROM tramites WHERE id = ?', [p.tramite_id]);
    // La sugerencia solo se aplica automáticamente si nadie fijó la prioridad manualmente.
    if (tramite && !tramite.prioridad_manual && tramite.estado !== 'finalizado' && tramite.prioridad !== p.prioridad_sugerida) {
      await ejecutar('UPDATE tramites SET prioridad = ? WHERE id = ?', [p.prioridad_sugerida, p.tramite_id]);
      await registrarHistorial(undefined, p.tramite_id, null, 'prioridad_sugerida_aplicada', `El modelo sugirió prioridad ${p.prioridad_sugerida} (antes ${tramite.prioridad})`, null, null, false);
    }
  }
  return { procesados: respuesta.predicciones.length, modelo: respuesta.modelo };
}

export async function modificarPrioridad(tramiteId: number, prioridad: Prioridad, justificacion: string, usuario: UsuarioAutenticado) {
  const tramite = await verificarAccesoTramite(usuario, tramiteId);
  if (tramite.anulado || tramite.estado === 'finalizado') throw conflicto('No se puede modificar la prioridad de un trámite finalizado o anulado');
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE tramites SET prioridad = ?, prioridad_manual = 1, justificacion_prioridad = ? WHERE id = ?', [prioridad, justificacion, tramiteId], conexion);
    await registrarHistorial(conexion, tramiteId, usuario.id, 'cambio_prioridad', `Prioridad ${tramite.prioridad} → ${prioridad}. Justificación: ${justificacion}`, null, null, false);
  });
  return { prioridad_anterior: tramite.prioridad, prioridad_nueva: prioridad };
}
