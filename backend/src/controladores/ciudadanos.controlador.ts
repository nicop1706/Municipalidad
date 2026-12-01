import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { enmascararDocumento, idEntero, paginacion, tipoDocumentoIdentidad, validarNumeroDocumento } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { conflicto, noEncontrado } from '../utilidades/errores';

const esquemaCiudadano = z
  .object({
    tipo_documento: tipoDocumentoIdentidad.default('DNI'),
    numero_documento: z.string().trim().min(6).max(15),
    nombres: z.string().trim().min(2).max(100),
    apellidos: z.string().trim().min(2).max(100),
    correo: z.string().trim().email().max(160).optional().nullable().or(z.literal('').transform(() => null)),
    telefono: z.string().trim().regex(/^[0-9+\- ]{6,20}$/, 'Teléfono inválido').optional().nullable().or(z.literal('').transform(() => null)),
    direccion: z.string().trim().max(255).optional().nullable(),
    consentimiento_datos: z.boolean().default(false),
  })
  .superRefine((d, ctx) => {
    const error = validarNumeroDocumento(d.tipo_documento, d.numero_documento);
    if (error) ctx.addIssue({ code: 'custom', path: ['numero_documento'], message: error });
  });

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const busqueda = z.string().trim().max(100).optional().parse(req.query.busqueda);
  const condiciones = ['1=1'];
  const parametros: unknown[] = [];
  if (busqueda) {
    condiciones.push('(c.numero_documento = ? OR c.nombres LIKE ? OR c.apellidos LIKE ? OR CONCAT(c.nombres, " ", c.apellidos) LIKE ?)');
    parametros.push(busqueda, `%${busqueda}%`, `%${busqueda}%`, `%${busqueda}%`);
  }
  const donde = condiciones.join(' AND ');
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM ciudadanos c WHERE ${donde}`, parametros))!.total;
  const filas = await consultar<any>(
    `SELECT c.id, c.tipo_documento, c.numero_documento, c.nombres, c.apellidos, c.correo, c.telefono, c.es_sintetico,
            (SELECT COUNT(*) FROM tramites t WHERE t.ciudadano_id = c.id) AS total_tramites
       FROM ciudadanos c WHERE ${donde} ORDER BY c.apellidos, c.nombres LIMIT ? OFFSET ?`,
    [...parametros, limite, (pagina - 1) * limite],
  );
  // En listados se enmascara el documento: el número completo solo se ve en el detalle (queda auditado).
  res.json({ total, pagina, limite, datos: filas.map((f) => ({ ...f, numero_documento: enmascararDocumento(f.numero_documento) })) });
}

export async function buscarPorDocumento(req: Request, res: Response) {
  const numero = z.string().trim().min(6).max(15).parse(req.params.numero);
  const fila = await consultarUno<any>('SELECT id, tipo_documento, numero_documento, nombres, apellidos FROM ciudadanos WHERE numero_documento = ?', [numero]);
  if (!fila) throw noEncontrado('Ciudadano');
  await registrarAuditoria({ req, accion: 'consulta_por_documento', entidad: 'ciudadanos', entidadId: fila.id });
  res.json(fila);
}

export async function obtener(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const ciudadano = await consultarUno<any>('SELECT * FROM ciudadanos WHERE id = ?', [id]);
  if (!ciudadano) throw noEncontrado('Ciudadano');
  const solicitudes = await consultar(
    `SELECT t.id, t.codigo, t.asunto, t.estado, t.prioridad, t.fecha_registro, t.fecha_limite, ct.nombre AS categoria
       FROM tramites t JOIN categorias_tramites ct ON ct.id = t.categoria_id
      WHERE t.ciudadano_id = ? AND t.anulado = 0 ORDER BY t.fecha_registro DESC`,
    [id],
  );
  const historial = await consultar(
    `SELECT h.fecha, h.accion, h.detalle, t.codigo FROM historial_tramites h
       JOIN tramites t ON t.id = h.tramite_id
      WHERE t.ciudadano_id = ? AND h.visible_ciudadano = 1 ORDER BY h.fecha DESC LIMIT 50`,
    [id],
  );
  await registrarAuditoria({ req, accion: 'consulta_detalle', entidad: 'ciudadanos', entidadId: id });
  res.json({ ciudadano, solicitudes, historial });
}

export async function crear(req: Request, res: Response) {
  const datos = esquemaCiudadano.parse(req.body);
  if (!datos.consentimiento_datos) {
    throw conflicto('Debe registrarse el consentimiento para el tratamiento de datos personales (Ley N.° 29733)');
  }
  const existente = await consultarUno('SELECT id FROM ciudadanos WHERE tipo_documento = ? AND numero_documento = ?', [datos.tipo_documento, datos.numero_documento]);
  if (existente) throw conflicto('Ya existe un ciudadano registrado con ese documento de identidad');
  const r = await ejecutar(
    `INSERT INTO ciudadanos (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, direccion, consentimiento_datos, fecha_consentimiento)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, UTC_TIMESTAMP())`,
    [datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, datos.correo?.toLowerCase() ?? null, datos.telefono ?? null, datos.direccion ?? null],
  );
  await registrarAuditoria({ req, accion: 'crear', entidad: 'ciudadanos', entidadId: r.insertId, cambios: { tipo_documento: datos.tipo_documento } });
  res.status(201).json({ id: r.insertId });
}

export async function actualizar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const datos = esquemaCiudadano.parse({ ...req.body, consentimiento_datos: true });
  const actual = await consultarUno<any>('SELECT * FROM ciudadanos WHERE id = ?', [id]);
  if (!actual) throw noEncontrado('Ciudadano');
  const duplicado = await consultarUno('SELECT id FROM ciudadanos WHERE tipo_documento = ? AND numero_documento = ? AND id <> ?', [datos.tipo_documento, datos.numero_documento, id]);
  if (duplicado) throw conflicto('Otro ciudadano ya usa ese documento de identidad');
  // Los datos de contacto que no se envían se conservan; solo se borran si llegan explícitamente como null o vacío.
  const contacto = (campo: 'correo' | 'telefono' | 'direccion') => {
    const valor = (datos as any)[campo];
    if (valor === undefined) return actual[campo] ?? null;
    return campo === 'correo' && valor ? String(valor).toLowerCase() : valor ?? null;
  };
  const nuevoCorreo = contacto('correo');
  const nuevoTelefono = contacto('telefono');
  const nuevaDireccion = contacto('direccion');
  await ejecutar(
    `UPDATE ciudadanos SET tipo_documento = ?, numero_documento = ?, nombres = ?, apellidos = ?, correo = ?, telefono = ?, direccion = ? WHERE id = ?`,
    [datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, nuevoCorreo, nuevoTelefono, nuevaDireccion, id],
  );
  const cambios: Record<string, { antes: unknown; despues: unknown }> = {};
  const nuevos: Record<string, unknown> = { nombres: datos.nombres, apellidos: datos.apellidos, correo: nuevoCorreo, telefono: nuevoTelefono, direccion: nuevaDireccion };
  for (const campo of ['nombres', 'apellidos', 'correo', 'telefono', 'direccion']) {
    if ((actual[campo] ?? null) !== (nuevos[campo] ?? null)) cambios[campo] = { antes: actual[campo], despues: nuevos[campo] };
  }
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'ciudadanos', entidadId: id, cambios: Object.keys(cambios) });
  res.json({ mensaje: 'Datos del ciudadano actualizados' });
}
