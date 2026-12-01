import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno } from '../configuracion/base_datos';
import { fechaISO, paginacion } from '../validaciones/comunes';
import { analizarJson } from '../utilidades/json';

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const f = z.object({
    entidad: z.string().trim().max(60).optional(),
    accion: z.string().trim().max(60).optional(),
    usuario: z.string().trim().max(160).optional(),
    desde: fechaISO.optional(),
    hasta: fechaISO.optional(),
  }).parse(req.query);
  const condiciones = ['1=1'];
  const parametros: unknown[] = [];
  if (f.entidad) { condiciones.push('entidad = ?'); parametros.push(f.entidad); }
  if (f.accion) { condiciones.push('accion = ?'); parametros.push(f.accion); }
  if (f.usuario) { condiciones.push('usuario_correo LIKE ?'); parametros.push(`%${f.usuario}%`); }
  if (f.desde) { condiciones.push('fecha >= ?'); parametros.push(f.desde); }
  if (f.hasta) { condiciones.push('fecha < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(f.hasta); }
  const donde = condiciones.join(' AND ');
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM auditoria WHERE ${donde}`, parametros))!.total;
  const filas = await consultar<any>(`SELECT id, usuario_id, usuario_correo, accion, entidad, entidad_id, cambios, direccion_ip, fecha FROM auditoria WHERE ${donde} ORDER BY id DESC LIMIT ? OFFSET ?`, [...parametros, limite, (pagina - 1) * limite]);
  res.json({ total, pagina, limite, datos: filas.map((x) => ({ ...x, cambios: analizarJson(x.cambios) })) });
}

export async function filtros(_req: Request, res: Response) {
  res.json({
    entidades: (await consultar<{ entidad: string }>('SELECT DISTINCT entidad FROM auditoria ORDER BY entidad')).map((f) => f.entidad),
    acciones: (await consultar<{ accion: string }>('SELECT DISTINCT accion FROM auditoria ORDER BY accion')).map((f) => f.accion),
  });
}
