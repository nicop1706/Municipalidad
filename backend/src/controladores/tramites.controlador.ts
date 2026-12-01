import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { ESTADOS_TRAMITE, PRIORIDADES } from '../tipos';
import { fechaISO, idEntero, paginacion } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import {
  cambiarEstado,
  crearTramite,
  elegirTrabajadorMenosCargado,
  ETIQUETAS_ESTADO,
  filtroAlcance,
  modificarPrioridad,
  registrarHistorial,
  TRANSICIONES,
  verificarAccesoTramite,
} from '../servicios/tramites.servicio';
import { notificarTramite } from '../servicios/notificaciones.servicio';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';
import { analizarJson } from '../utilidades/json';
import { aFechaSql } from '../utilidades/codigos';

const SELECT_LISTADO = `
  SELECT t.id, t.codigo, t.asunto, t.estado, t.prioridad, t.prioridad_manual, t.complejidad, t.fecha_registro, t.fecha_limite,
         t.fecha_finalizacion, t.anulado, t.es_sintetico,
         c.id AS ciudadano_id, CONCAT(c.nombres, ' ', c.apellidos) AS ciudadano,
         ct.nombre AS categoria, a.id AS area_id, a.nombre AS area,
         CONCAT(w.nombres, ' ', w.apellidos) AS responsable,
         DATEDIFF(UTC_DATE(), DATE(t.fecha_registro)) AS dias_transcurridos,
         DATEDIFF(t.fecha_limite, UTC_DATE()) AS dias_restantes,
         p.dias_estimados, p.riesgo_retraso, p.prioridad_sugerida, p.es_anomalia
    FROM tramites t
    JOIN ciudadanos c ON c.id = t.ciudadano_id
    JOIN categorias_tramites ct ON ct.id = t.categoria_id
    JOIN areas a ON a.id = t.area_id
    LEFT JOIN trabajadores w ON w.id = t.trabajador_id
    LEFT JOIN predicciones_ml p ON p.id = (SELECT MAX(pp.id) FROM predicciones_ml pp WHERE pp.tramite_id = t.id)`;

const esquemaFiltros = paginacion.extend({
  estado: z.enum(ESTADOS_TRAMITE).optional(),
  prioridad: z.enum(PRIORIDADES).optional(),
  area_id: z.coerce.number().int().positive().optional(),
  categoria_id: z.coerce.number().int().positive().optional(),
  busqueda: z.string().trim().max(100).optional(),
  desde: fechaISO.optional(),
  hasta: fechaISO.optional(),
  retrasados: z.enum(['true', 'false']).optional(),
  incluir_anulados: z.enum(['true', 'false']).optional(),
});

function construirFiltros(req: Request, soloAbiertos: boolean) {
  const f = esquemaFiltros.parse(req.query);
  const alcance = filtroAlcance(req.usuario!);
  const condiciones: string[] = ['1=1'];
  const parametros: unknown[] = [...alcance.parametros];
  if (alcance.sql) condiciones.push(alcance.sql.replace(/^ AND /, ''));
  if (f.incluir_anulados !== 'true') condiciones.push('t.anulado = 0');
  if (soloAbiertos) condiciones.push("t.estado <> 'finalizado'");
  if (f.estado) { condiciones.push('t.estado = ?'); parametros.push(f.estado); }
  if (f.prioridad) { condiciones.push('t.prioridad = ?'); parametros.push(f.prioridad); }
  if (f.area_id) { condiciones.push('t.area_id = ?'); parametros.push(f.area_id); }
  if (f.categoria_id) { condiciones.push('t.categoria_id = ?'); parametros.push(f.categoria_id); }
  if (f.desde) { condiciones.push('t.fecha_registro >= ?'); parametros.push(f.desde); }
  if (f.hasta) { condiciones.push('t.fecha_registro < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(f.hasta); }
  if (f.retrasados === 'true') condiciones.push("t.fecha_limite < UTC_DATE() AND t.estado <> 'finalizado'");
  if (f.busqueda) {
    condiciones.push('(t.codigo LIKE ? OR t.asunto LIKE ? OR c.numero_documento = ? OR c.apellidos LIKE ? OR c.nombres LIKE ?)');
    parametros.push(`%${f.busqueda}%`, `%${f.busqueda}%`, f.busqueda, `%${f.busqueda}%`, `%${f.busqueda}%`);
  }
  return { f, donde: condiciones.join(' AND '), parametros };
}

export async function listar(req: Request, res: Response) {
  const { f, donde, parametros } = construirFiltros(req, false);
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id WHERE ${donde}`, parametros))!.total;
  const datos = await consultar(`${SELECT_LISTADO} WHERE ${donde} ORDER BY t.fecha_registro DESC, t.id DESC LIMIT ? OFFSET ?`, [...parametros, f.limite, (f.pagina - 1) * f.limite]);
  res.json({ total, pagina: f.pagina, limite: f.limite, datos });
}

/** Bandeja priorizada: solo trámites abiertos, ordenados por prioridad, riesgo de retraso y plazo. */
export async function bandejaPriorizada(req: Request, res: Response) {
  const { f, donde, parametros } = construirFiltros(req, true);
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id WHERE ${donde}`, parametros))!.total;
  const datos = await consultar(
    `${SELECT_LISTADO} WHERE ${donde}
      ORDER BY FIELD(t.prioridad, 'critica', 'alta', 'media', 'baja'), COALESCE(p.riesgo_retraso, 0) DESC, t.fecha_limite ASC
      LIMIT ? OFFSET ?`,
    [...parametros, f.limite, (f.pagina - 1) * f.limite],
  );
  res.json({ total, pagina: f.pagina, limite: f.limite, datos });
}

export async function obtener(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  await verificarAccesoTramite(req.usuario!, id);
  const tramite = await consultarUno<any>(`${SELECT_LISTADO} WHERE t.id = ?`, [id]);
  const detalle = await consultarUno<any>(
    `SELECT t.descripcion, t.observaciones, t.codigo_seguimiento, t.justificacion_prioridad, t.motivo_anulacion,
            c.numero_documento, c.tipo_documento, c.correo AS ciudadano_correo, c.telefono AS ciudadano_telefono
       FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id WHERE t.id = ?`, [id]);
  const documentos = await consultar(
    `SELECT id, tipo_documento, clasificacion_automatica, nombre_original, mime, tamano_bytes, version, observado, observacion, usado_ocr, creado_en
       FROM documentos WHERE tramite_id = ? ORDER BY creado_en DESC`, [id]);
  const historial = await consultar(
    `SELECT h.id, h.accion, h.estado_anterior, h.estado_nuevo, h.detalle, h.fecha, h.visible_ciudadano,
            CONCAT(u.nombres, ' ', u.apellidos) AS usuario
       FROM historial_tramites h LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.tramite_id = ? ORDER BY h.fecha DESC, h.id DESC`, [id]);
  const asignaciones = await consultar(
    `SELECT a.id, a.motivo, a.vigente, a.fecha_asignacion, CONCAT(w.nombres, ' ', w.apellidos) AS trabajador
       FROM asignaciones a JOIN trabajadores w ON w.id = a.trabajador_id WHERE a.tramite_id = ? ORDER BY a.id DESC`, [id]);
  const prediccion = await consultarUno<any>('SELECT * FROM predicciones_ml WHERE tramite_id = ? ORDER BY id DESC LIMIT 1', [id]);
  const satisfaccion = await consultarUno('SELECT puntaje, comentario FROM encuestas_satisfaccion WHERE tramite_id = ?', [id]);
  res.json({
    ...tramite,
    ...detalle,
    transiciones_permitidas: TRANSICIONES[tramite.estado as keyof typeof TRANSICIONES].map((e) => ({ valor: e, etiqueta: ETIQUETAS_ESTADO[e] })),
    documentos,
    historial,
    asignaciones,
    prediccion: prediccion
      ? { ...prediccion, motivos_anomalia: analizarJson(prediccion.motivos_anomalia, []), explicacion: analizarJson(prediccion.explicacion, {}) }
      : null,
    satisfaccion,
  });
}

const esquemaCreacion = z.object({
  ciudadano_id: idEntero,
  categoria_id: idEntero,
  asunto: z.string().trim().min(5, 'El asunto debe tener al menos 5 caracteres').max(200),
  descripcion: z.string().trim().max(5000).optional().nullable(),
  complejidad: z.number().int().min(1).max(5).optional(),
  fecha_limite: fechaISO.optional(),
});

export async function crear(req: Request, res: Response) {
  const datos = esquemaCreacion.parse(req.body);
  const r = await crearTramite(datos, req.usuario!.id);
  await registrarAuditoria({ req, accion: 'crear', entidad: 'tramites', entidadId: r.id, cambios: { codigo: r.codigo, categoria_id: datos.categoria_id } });
  res.status(201).json(r);
}

export async function actualizar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const datos = esquemaCreacion.pick({ asunto: true, descripcion: true, complejidad: true, fecha_limite: true }).partial().parse(req.body);
  const tramite = await verificarAccesoTramite(req.usuario!, id);
  if (tramite.anulado || tramite.estado === 'finalizado') throw conflicto('No se puede editar un trámite finalizado o anulado');
  if (datos.fecha_limite && datos.fecha_limite < aFechaSql(new Date(tramite.fecha_registro))) throw new ErrorHttp(400, 'La fecha límite no puede ser anterior a la fecha de registro');
  const campos: string[] = [];
  const valores: unknown[] = [];
  const cambios: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(datos)) {
    if (valor !== undefined) { campos.push(`${clave} = ?`); valores.push(valor); cambios[clave] = valor; }
  }
  if (!campos.length) throw new ErrorHttp(400, 'No se enviaron campos para actualizar');
  await transaccion(async (conexion) => {
    await ejecutar(`UPDATE tramites SET ${campos.join(', ')} WHERE id = ?`, [...valores, id], conexion);
    await registrarHistorial(conexion, id, req.usuario!.id, 'edicion', `Campos modificados: ${Object.keys(cambios).join(', ')}`, null, null, false);
  });
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'tramites', entidadId: id, cambios });
  res.json({ mensaje: 'Trámite actualizado' });
}

export async function cambiarEstadoControlador(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { estado, observacion } = z.object({ estado: z.enum(ESTADOS_TRAMITE), observacion: z.string().trim().max(500).optional().nullable() }).parse(req.body);
  await verificarAccesoTramite(req.usuario!, id);
  const r = await cambiarEstado(id, estado, observacion ?? null, req.usuario!);
  await registrarAuditoria({ req, accion: 'cambio_estado', entidad: 'tramites', entidadId: id, cambios: r });
  res.json(r);
}

export async function anular(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { motivo } = z.object({ motivo: z.string().trim().min(10, 'Indique el motivo de la anulación (mínimo 10 caracteres)').max(500) }).parse(req.body);
  const tramite = await verificarAccesoTramite(req.usuario!, id);
  if (tramite.anulado) throw conflicto('El trámite ya está anulado');
  if (tramite.estado === 'finalizado') throw conflicto('Un trámite finalizado no puede anularse');
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE tramites SET anulado = 1, motivo_anulacion = ? WHERE id = ?', [motivo, id], conexion);
    await registrarHistorial(conexion, id, req.usuario!.id, 'anulacion', motivo);
  });
  await notificarTramite(id, { evento: 'cambio_estado', titulo: `${tramite.codigo}: Anulado`, mensaje: `El trámite ${tramite.codigo} fue anulado. Motivo: ${motivo}` });
  await registrarAuditoria({ req, accion: 'anular', entidad: 'tramites', entidadId: id, cambios: { motivo } });
  res.json({ mensaje: 'Trámite anulado' });
}

export async function asignar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { trabajador_id, motivo } = z.object({ trabajador_id: idEntero, motivo: z.string().trim().max(255).optional() }).parse(req.body);
  const tramite = await verificarAccesoTramite(req.usuario!, id);
  const trabajador = await consultarUno<any>('SELECT id, area_id, nombres, apellidos FROM trabajadores WHERE id = ? AND activo = 1', [trabajador_id]);
  if (!trabajador) throw noEncontrado('Trabajador');
  if (trabajador.area_id !== tramite.area_id) throw new ErrorHttp(400, 'El trabajador pertenece a otra área. Derive primero el trámite al área correspondiente');
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE asignaciones SET vigente = 0 WHERE tramite_id = ?', [id], conexion);
    await ejecutar('INSERT INTO asignaciones (tramite_id, trabajador_id, asignado_por, motivo) VALUES (?, ?, ?, ?)', [id, trabajador_id, req.usuario!.id, motivo ?? 'Asignación manual'], conexion);
    await ejecutar('UPDATE tramites SET trabajador_id = ? WHERE id = ?', [trabajador_id, id], conexion);
    await registrarHistorial(conexion, id, req.usuario!.id, 'asignacion', `Asignado a ${trabajador.nombres} ${trabajador.apellidos}`, null, null, false);
  });
  await registrarAuditoria({ req, accion: 'asignar', entidad: 'tramites', entidadId: id, cambios: { trabajador_id } });
  res.json({ mensaje: 'Trámite asignado' });
}

export async function derivar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { area_id, motivo } = z.object({ area_id: idEntero, motivo: z.string().trim().min(5).max(255) }).parse(req.body);
  const tramite = await verificarAccesoTramite(req.usuario!, id);
  if (tramite.anulado || tramite.estado === 'finalizado') throw conflicto('No se puede derivar un trámite finalizado o anulado');
  const area = await consultarUno<any>('SELECT id, nombre FROM areas WHERE id = ? AND activa = 1', [area_id]);
  if (!area) throw noEncontrado('Área');
  await transaccion(async (conexion) => {
    const trabajadorId = await elegirTrabajadorMenosCargado(area_id, conexion);
    await ejecutar('UPDATE asignaciones SET vigente = 0 WHERE tramite_id = ?', [id], conexion);
    await ejecutar('UPDATE tramites SET area_id = ?, trabajador_id = ? WHERE id = ?', [area_id, trabajadorId, id], conexion);
    if (trabajadorId) await ejecutar('INSERT INTO asignaciones (tramite_id, trabajador_id, asignado_por, motivo) VALUES (?, ?, ?, ?)', [id, trabajadorId, req.usuario!.id, `Derivación: ${motivo}`], conexion);
    await registrarHistorial(conexion, id, req.usuario!.id, 'derivacion', `Derivado a ${area.nombre}. ${motivo}`);
  });
  await registrarAuditoria({ req, accion: 'derivar', entidad: 'tramites', entidadId: id, cambios: { area_id, motivo } });
  res.json({ mensaje: `Trámite derivado a ${area.nombre}` });
}

export async function cambiarPrioridad(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { prioridad, justificacion } = z.object({
    prioridad: z.enum(PRIORIDADES),
    justificacion: z.string().trim().min(10, 'La justificación debe tener al menos 10 caracteres').max(500),
  }).parse(req.body);
  const r = await modificarPrioridad(id, prioridad, justificacion, req.usuario!);
  await registrarAuditoria({ req, accion: 'cambio_prioridad', entidad: 'tramites', entidadId: id, cambios: { ...r, justificacion } });
  res.json(r);
}

export async function listarCategorias(_req: Request, res: Response) {
  res.json(await consultar(
    `SELECT ct.id, ct.nombre, ct.descripcion, ct.plazo_dias, ct.complejidad_base, ct.documentos_requeridos, ct.activa, a.id AS area_id, a.nombre AS area
       FROM categorias_tramites ct JOIN areas a ON a.id = ct.area_id ORDER BY ct.nombre`));
}
