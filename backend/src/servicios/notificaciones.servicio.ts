import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { enviarCorreo } from './correo.servicio';

export type EventoNotificacion =
  | 'solicitud_registrada'
  | 'documento_recibido'
  | 'documento_observado'
  | 'cambio_estado'
  | 'tramite_por_vencer'
  | 'tramite_retrasado'
  | 'solicitud_finalizada'
  | 'asignacion'
  | 'postulacion_registrada'
  | 'cambio_estado_postulacion';

interface Destinatario {
  /** Puede ser null: un ciudadano atendido en ventanilla no necesita cuenta, pero sí puede recibir correo. */
  usuarioId: number | null;
  correo?: string | null;
  /** 'portal' para ciudadanos y postulantes; 'interna' para personal municipal. */
  canal: 'interna' | 'portal';
}

interface DatosNotificacion {
  tramiteId?: number | null;
  evento: EventoNotificacion;
  titulo: string;
  mensaje: string;
}

/**
 * Crea la notificación en el canal propio del destinatario y, si hay correo,
 * registra además el intento de envío por correo con su resultado.
 */
export async function notificar(destino: Destinatario, datos: DatosNotificacion): Promise<void> {
  try {
    if (destino.usuarioId) {
      await ejecutar(
        `INSERT INTO notificaciones (usuario_id, tramite_id, evento, titulo, mensaje, canal, estado_envio, detalle_envio)
         VALUES (?, ?, ?, ?, ?, ?, 'enviado', 'Notificación registrada en la plataforma')`,
        [destino.usuarioId, datos.tramiteId ?? null, datos.evento, datos.titulo, datos.mensaje.slice(0, 500), destino.canal],
      );
    }
    if (destino.correo) {
      // El resultado real del envío (enviado, fallido u omitido) siempre se registra, tenga o no cuenta el destinatario.
      const resultado = await enviarCorreo(destino.correo, datos.titulo, datos.mensaje);
      await ejecutar(
        `INSERT INTO notificaciones (usuario_id, destinatario_correo, tramite_id, evento, titulo, mensaje, canal, estado_envio, detalle_envio, leida)
         VALUES (?, ?, ?, ?, ?, ?, 'correo', ?, ?, 1)`,
        [destino.usuarioId, destino.correo, datos.tramiteId ?? null, datos.evento, datos.titulo, datos.mensaje.slice(0, 500), resultado.estado, resultado.detalle],
      );
    }
  } catch (error) {
    console.error('[notificaciones] error al notificar', error);
  }
}

/** Notifica a todas las partes interesadas de un trámite: ciudadano, responsable asignado y jefe de área. */
export async function notificarTramite(tramiteId: number, datos: Omit<DatosNotificacion, 'tramiteId'>, incluirCiudadano = true): Promise<void> {
  const tramite = await consultarUno<any>(
    `SELECT t.id, t.area_id, t.trabajador_id, c.usuario_id AS ciudadano_usuario, c.correo AS ciudadano_correo,
            w.usuario_id AS trabajador_usuario, w.correo AS trabajador_correo, a.jefe_usuario_id
       FROM tramites t
       JOIN ciudadanos c ON c.id = t.ciudadano_id
       JOIN areas a ON a.id = t.area_id
       LEFT JOIN trabajadores w ON w.id = t.trabajador_id
      WHERE t.id = ?`,
    [tramiteId],
  );
  if (!tramite) return;
  const mismos = new Set<number>();
  if (incluirCiudadano && (tramite.ciudadano_usuario || tramite.ciudadano_correo)) {
    await notificar({ usuarioId: tramite.ciudadano_usuario ?? null, correo: tramite.ciudadano_correo, canal: 'portal' }, { ...datos, tramiteId });
  }
  for (const [usuarioId, correo] of [
    [tramite.trabajador_usuario, tramite.trabajador_correo],
    [tramite.jefe_usuario_id, null],
  ] as [number | null, string | null][]) {
    if (usuarioId && !mismos.has(usuarioId)) {
      mismos.add(usuarioId);
      await notificar({ usuarioId, correo, canal: 'interna' }, { ...datos, tramiteId });
    }
  }
}

export async function listarNotificaciones(usuarioId: number, soloNoLeidas: boolean, limite = 50) {
  return consultar(
    `SELECT id, tramite_id, evento, titulo, mensaje, canal, estado_envio, leida, creado_en
       FROM notificaciones
      WHERE usuario_id = ? AND canal <> 'correo' ${soloNoLeidas ? 'AND leida = 0' : ''}
      ORDER BY creado_en DESC, id DESC LIMIT ?`,
    [usuarioId, limite],
  );
}

export async function contarNoLeidas(usuarioId: number): Promise<number> {
  const fila = await consultarUno<{ total: number }>(
    "SELECT COUNT(*) AS total FROM notificaciones WHERE usuario_id = ? AND leida = 0 AND canal <> 'correo'",
    [usuarioId],
  );
  return Number(fila?.total ?? 0);
}
