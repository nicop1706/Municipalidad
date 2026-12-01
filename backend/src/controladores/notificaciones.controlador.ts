import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, ejecutar } from '../configuracion/base_datos';
import { idEntero, paginacion } from '../validaciones/comunes';
import { contarNoLeidas, listarNotificaciones } from '../servicios/notificaciones.servicio';
import { ejecutarVigilancia } from '../servicios/vigilancia.servicio';

export async function listar(req: Request, res: Response) {
  const soloNoLeidas = req.query.no_leidas === 'true';
  const datos = await listarNotificaciones(req.usuario!.id, soloNoLeidas, 100);
  res.json({ no_leidas: await contarNoLeidas(req.usuario!.id), datos });
}

export async function contar(req: Request, res: Response) {
  res.json({ no_leidas: await contarNoLeidas(req.usuario!.id) });
}

export async function marcarLeida(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  await ejecutar('UPDATE notificaciones SET leida = 1 WHERE id = ? AND usuario_id = ?', [id, req.usuario!.id]);
  res.json({ mensaje: 'Notificación marcada como leída' });
}

export async function marcarTodas(req: Request, res: Response) {
  await ejecutar("UPDATE notificaciones SET leida = 1 WHERE usuario_id = ? AND canal <> 'correo'", [req.usuario!.id]);
  res.json({ mensaje: 'Todas las notificaciones fueron marcadas como leídas' });
}

/** Registro de resultados de envío por canal (para administradores). */
export async function registroEnvios(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const { canal, estado } = z.object({ canal: z.enum(['interna', 'correo', 'portal']).optional(), estado: z.enum(['pendiente', 'enviado', 'fallido', 'omitido']).optional() }).parse(req.query);
  const condiciones = ['1=1'];
  const parametros: unknown[] = [];
  if (canal) { condiciones.push('n.canal = ?'); parametros.push(canal); }
  if (estado) { condiciones.push('n.estado_envio = ?'); parametros.push(estado); }
  const datos = await consultar(
    `SELECT n.id, n.evento, n.titulo, n.canal, n.estado_envio, n.detalle_envio, n.creado_en, COALESCE(u.correo, n.destinatario_correo) AS destinatario
       FROM notificaciones n LEFT JOIN usuarios u ON u.id = n.usuario_id
      WHERE ${condiciones.join(' AND ')} ORDER BY n.id DESC LIMIT ? OFFSET ?`,
    [...parametros, limite, (pagina - 1) * limite],
  );
  const resumen = await consultar('SELECT canal, estado_envio, COUNT(*) AS total FROM notificaciones GROUP BY canal, estado_envio');
  res.json({ resumen, datos });
}

/** Ejecuta manualmente la revisión de trámites por vencer o retrasados. */
export async function ejecutarRevision(_req: Request, res: Response) {
  res.json(await ejecutarVigilancia());
}
