import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { idEntero, validarNumeroDocumento } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { elegirTrabajadorMenosCargado, registrarHistorial } from '../servicios/tramites.servicio';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';

const esquemaArea = z.object({
  nombre: z.string().trim().min(3).max(120),
  sigla: z.string().trim().min(2).max(12).toUpperCase(),
  descripcion: z.string().trim().max(255).optional().nullable(),
  jefe_usuario_id: idEntero.optional().nullable(),
  capacidad_diaria: z.number().int().min(1).max(1000).default(20),
  activa: z.boolean().default(true),
});

export async function listarAreas(_req: Request, res: Response) {
  res.json(await consultar(
    `SELECT a.id, a.nombre, a.sigla, a.descripcion, a.capacidad_diaria, a.activa, a.jefe_usuario_id,
            CONCAT(u.nombres, ' ', u.apellidos) AS jefe,
            (SELECT COUNT(*) FROM trabajadores w WHERE w.area_id = a.id AND w.activo = 1) AS trabajadores
       FROM areas a LEFT JOIN usuarios u ON u.id = a.jefe_usuario_id ORDER BY a.nombre`));
}

export async function crearArea(req: Request, res: Response) {
  const d = esquemaArea.parse(req.body);
  const r = await ejecutar('INSERT INTO areas (nombre, sigla, descripcion, jefe_usuario_id, capacidad_diaria, activa) VALUES (?, ?, ?, ?, ?, ?)', [d.nombre, d.sigla, d.descripcion ?? null, d.jefe_usuario_id ?? null, d.capacidad_diaria, d.activa ? 1 : 0]);
  await registrarAuditoria({ req, accion: 'crear', entidad: 'areas', entidadId: r.insertId, cambios: d });
  res.status(201).json({ id: r.insertId });
}

export async function actualizarArea(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = esquemaArea.parse(req.body);
  const r = await ejecutar('UPDATE areas SET nombre = ?, sigla = ?, descripcion = ?, jefe_usuario_id = ?, capacidad_diaria = ?, activa = ? WHERE id = ?', [d.nombre, d.sigla, d.descripcion ?? null, d.jefe_usuario_id ?? null, d.capacidad_diaria, d.activa ? 1 : 0, id]);
  if (!r.affectedRows) throw noEncontrado('Área');
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'areas', entidadId: id, cambios: d });
  res.json({ mensaje: 'Área actualizada' });
}

const esquemaTrabajador = z.object({
  area_id: idEntero,
  usuario_id: idEntero.optional().nullable(),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  documento_identidad: z.string().trim().regex(/^\d{8}$/, 'El DNI debe tener 8 dígitos'),
  cargo: z.string().trim().min(2).max(100),
  correo: z.string().trim().email().optional().nullable(),
  activo: z.boolean().default(true),
});

export async function listarTrabajadores(req: Request, res: Response) {
  const areaId = z.coerce.number().int().positive().optional().parse(req.query.area_id);
  res.json(await consultar(
    `SELECT w.id, w.area_id, a.nombre AS area, w.nombres, w.apellidos, w.cargo, w.correo, w.activo, w.usuario_id,
            (SELECT COUNT(*) FROM tramites t WHERE t.trabajador_id = w.id AND t.estado <> 'finalizado' AND t.anulado = 0) AS tramites_abiertos
       FROM trabajadores w JOIN areas a ON a.id = w.area_id ${areaId ? 'WHERE w.area_id = ?' : ''} ORDER BY w.apellidos, w.nombres`,
    areaId ? [areaId] : []));
}

export async function crearTrabajador(req: Request, res: Response) {
  const d = esquemaTrabajador.parse(req.body);
  const error = validarNumeroDocumento('DNI', d.documento_identidad);
  if (error) throw new ErrorHttp(400, error);
  const r = await ejecutar('INSERT INTO trabajadores (usuario_id, area_id, nombres, apellidos, documento_identidad, cargo, correo, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [d.usuario_id ?? null, d.area_id, d.nombres, d.apellidos, d.documento_identidad, d.cargo, d.correo ?? null, d.activo ? 1 : 0]);
  await registrarAuditoria({ req, accion: 'crear', entidad: 'trabajadores', entidadId: r.insertId, cambios: { area_id: d.area_id, cargo: d.cargo } });
  res.status(201).json({ id: r.insertId });
}

export async function actualizarTrabajador(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = esquemaTrabajador.parse(req.body);
  const r = await ejecutar('UPDATE trabajadores SET usuario_id = ?, area_id = ?, nombres = ?, apellidos = ?, documento_identidad = ?, cargo = ?, correo = ?, activo = ? WHERE id = ?', [d.usuario_id ?? null, d.area_id, d.nombres, d.apellidos, d.documento_identidad, d.cargo, d.correo ?? null, d.activo ? 1 : 0, id]);
  if (!r.affectedRows) throw noEncontrado('Trabajador');
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'trabajadores', entidadId: id });
  res.json({ mensaje: 'Trabajador actualizado' });
}

/** Panel de carga laboral e indicadores por departamento. */
export async function cargaLaboral(_req: Request, res: Response) {
  const areas = await consultar<any>(
    `SELECT a.id, a.nombre, a.sigla, a.capacidad_diaria,
            SUM(t.id IS NOT NULL AND t.estado <> 'finalizado' AND t.anulado = 0) AS abiertos,
            SUM(t.id IS NOT NULL AND t.estado <> 'finalizado' AND t.anulado = 0 AND t.fecha_limite < UTC_DATE()) AS retrasados,
            SUM(t.estado = 'finalizado') AS finalizados,
            AVG(CASE WHEN t.estado = 'finalizado' THEN DATEDIFF(t.fecha_finalizacion, t.fecha_registro) END) AS promedio_dias
       FROM areas a LEFT JOIN tramites t ON t.area_id = a.id WHERE a.activa = 1 GROUP BY a.id ORDER BY a.nombre`);
  const trabajadores = await consultar<any>(
    `SELECT w.id, w.area_id, CONCAT(w.nombres, ' ', w.apellidos) AS nombre, w.cargo,
            SUM(t.id IS NOT NULL AND t.estado <> 'finalizado' AND t.anulado = 0) AS abiertos,
            SUM(t.id IS NOT NULL AND t.estado <> 'finalizado' AND t.anulado = 0 AND t.fecha_limite < UTC_DATE()) AS retrasados
       FROM trabajadores w LEFT JOIN tramites t ON t.trabajador_id = w.id WHERE w.activo = 1 GROUP BY w.id ORDER BY nombre`);
  const num = (v: unknown) => Number(v ?? 0);
  res.json({
    areas: areas.map((a) => ({ ...a, abiertos: num(a.abiertos), retrasados: num(a.retrasados), finalizados: num(a.finalizados), promedio_dias: a.promedio_dias === null ? null : Number(Number(a.promedio_dias).toFixed(1)) })),
    trabajadores: trabajadores.map((t) => ({ ...t, abiertos: num(t.abiertos), retrasados: num(t.retrasados) })),
  });
}

export async function historialAsignaciones(req: Request, res: Response) {
  const trabajadorId = z.coerce.number().int().positive().optional().parse(req.query.trabajador_id);
  res.json(await consultar(
    `SELECT a.id, a.fecha_asignacion, a.motivo, a.vigente, t.codigo, t.asunto, CONCAT(w.nombres, ' ', w.apellidos) AS trabajador,
            CONCAT(u.nombres, ' ', u.apellidos) AS asignado_por
       FROM asignaciones a JOIN tramites t ON t.id = a.tramite_id JOIN trabajadores w ON w.id = a.trabajador_id
       LEFT JOIN usuarios u ON u.id = a.asignado_por
      ${trabajadorId ? 'WHERE a.trabajador_id = ?' : ''} ORDER BY a.id DESC LIMIT 200`,
    trabajadorId ? [trabajadorId] : []));
}

/** Distribuye los trámites abiertos sin responsable del área entre el personal con menor carga. */
export async function distribuir(req: Request, res: Response) {
  const areaId = idEntero.parse(req.params.id);
  const area = await consultarUno('SELECT id FROM areas WHERE id = ? AND activa = 1', [areaId]);
  if (!area) throw noEncontrado('Área');
  const pendientes = await consultar<{ id: number }>("SELECT id FROM tramites WHERE area_id = ? AND trabajador_id IS NULL AND estado <> 'finalizado' AND anulado = 0", [areaId]);
  if (!pendientes.length) return res.json({ asignados: 0, mensaje: 'No hay trámites sin responsable en esta área' });
  let asignados = 0;
  await transaccion(async (conexion) => {
    for (const p of pendientes) {
      const trabajadorId = await elegirTrabajadorMenosCargado(areaId, conexion);
      if (!trabajadorId) throw conflicto('El área no tiene personal activo para recibir trámites');
      await ejecutar('UPDATE tramites SET trabajador_id = ? WHERE id = ?', [trabajadorId, p.id], conexion);
      await ejecutar('INSERT INTO asignaciones (tramite_id, trabajador_id, asignado_por, motivo) VALUES (?, ?, ?, ?)', [p.id, trabajadorId, req.usuario!.id, 'Distribución automática por menor carga'], conexion);
      await registrarHistorial(conexion, p.id, req.usuario!.id, 'asignacion', 'Distribución automática por menor carga', null, null, false);
      asignados++;
    }
  });
  await registrarAuditoria({ req, accion: 'distribuir', entidad: 'areas', entidadId: areaId, cambios: { asignados } });
  res.json({ asignados, mensaje: `Se asignaron ${asignados} trámite(s)` });
}
