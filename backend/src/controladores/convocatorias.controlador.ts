import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { fechaISO, idEntero, paginacion } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';
import { aFechaSql, formatearCodigoConvocatoria } from '../utilidades/codigos';

const esquemaRequisito = z.object({
  tipo: z.enum(['formacion', 'experiencia', 'conocimiento', 'habilidad', 'certificacion', 'idioma']),
  descripcion: z.string().trim().min(2).max(255),
  obligatorio: z.boolean().default(true),
  peso: z.number().int().min(1).max(5).default(1),
});

const esquemaConvocatoria = z.object({
  puesto: z.string().trim().min(3).max(140),
  area_id: idEntero.optional().nullable(),
  descripcion: z.string().trim().max(5000).optional().nullable(),
  formacion_requerida: z.string().trim().max(255).optional().nullable(),
  anios_experiencia_minimos: z.number().int().min(0).max(40).default(0),
  vacantes: z.number().int().min(1).max(100).default(1),
  fecha_inicio: fechaISO,
  fecha_cierre: fechaISO,
  requisitos: z.array(esquemaRequisito).max(40).default([]),
}).superRefine((d, ctx) => {
  if (d.fecha_cierre < d.fecha_inicio) ctx.addIssue({ code: 'custom', path: ['fecha_cierre'], message: 'La fecha de cierre no puede ser anterior a la de inicio' });
});

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const estado = z.enum(['borrador', 'publicada', 'cerrada']).optional().parse(req.query.estado);
  const donde = estado ? 'WHERE c.estado = ?' : '';
  const params = estado ? [estado] : [];
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM convocatorias c ${donde}`, params))!.total;
  const datos = await consultar(
    `SELECT c.id, c.codigo, c.puesto, c.estado, c.vacantes, c.fecha_inicio, c.fecha_cierre, c.anios_experiencia_minimos, c.es_sintetico,
            a.nombre AS area,
            (SELECT COUNT(*) FROM postulaciones p WHERE p.convocatoria_id = c.id) AS postulaciones,
            (SELECT COUNT(*) FROM curriculos cv WHERE cv.convocatoria_id = c.id) AS curriculos
       FROM convocatorias c LEFT JOIN areas a ON a.id = c.area_id ${donde} ORDER BY c.creado_en DESC, c.id DESC LIMIT ? OFFSET ?`,
    [...params, limite, (pagina - 1) * limite]);
  res.json({ total, pagina, limite, datos });
}

export async function obtener(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const conv = await consultarUno<any>('SELECT c.*, a.nombre AS area FROM convocatorias c LEFT JOIN areas a ON a.id = c.area_id WHERE c.id = ?', [id]);
  if (!conv) throw noEncontrado('Convocatoria');
  const requisitos = await consultar('SELECT id, tipo, descripcion, obligatorio, peso FROM requisitos_convocatoria WHERE convocatoria_id = ? ORDER BY id', [id]);
  res.json({ ...conv, requisitos });
}

async function guardarRequisitos(conexion: any, convocatoriaId: number, requisitos: z.infer<typeof esquemaRequisito>[]) {
  await ejecutar('DELETE FROM requisitos_convocatoria WHERE convocatoria_id = ?', [convocatoriaId], conexion);
  for (const r of requisitos) {
    await ejecutar('INSERT INTO requisitos_convocatoria (convocatoria_id, tipo, descripcion, obligatorio, peso) VALUES (?, ?, ?, ?, ?)', [convocatoriaId, r.tipo, r.descripcion, r.obligatorio ? 1 : 0, r.peso], conexion);
  }
}

export async function crear(req: Request, res: Response) {
  const d = esquemaConvocatoria.parse(req.body);
  const id = await transaccion(async (conexion) => {
    const r = await ejecutar(
      `INSERT INTO convocatorias (codigo, puesto, area_id, descripcion, formacion_requerida, anios_experiencia_minimos, vacantes, estado, fecha_inicio, fecha_cierre, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'borrador', ?, ?, ?)`,
      [`TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`, d.puesto, d.area_id ?? null, d.descripcion ?? null, d.formacion_requerida ?? null, d.anios_experiencia_minimos, d.vacantes, d.fecha_inicio, d.fecha_cierre, req.usuario!.id],
      conexion);
    await ejecutar('UPDATE convocatorias SET codigo = ? WHERE id = ?', [formatearCodigoConvocatoria(r.insertId), r.insertId], conexion);
    await guardarRequisitos(conexion, r.insertId, d.requisitos);
    return r.insertId;
  });
  await registrarAuditoria({ req, accion: 'crear', entidad: 'convocatorias', entidadId: id, cambios: { puesto: d.puesto } });
  res.status(201).json({ id });
}

export async function actualizar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = esquemaConvocatoria.parse(req.body);
  const actual = await consultarUno<any>('SELECT estado FROM convocatorias WHERE id = ?', [id]);
  if (!actual) throw noEncontrado('Convocatoria');
  if (actual.estado === 'cerrada') throw conflicto('Una convocatoria cerrada no puede editarse');
  if (actual.estado === 'publicada') {
    const hay = await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM postulaciones WHERE convocatoria_id = ?', [id]);
    if (Number(hay?.n) > 0) throw conflicto('La convocatoria ya recibió postulaciones; sus requisitos no pueden modificarse para mantener la equidad del proceso');
  }
  await transaccion(async (conexion) => {
    await ejecutar(
      'UPDATE convocatorias SET puesto = ?, area_id = ?, descripcion = ?, formacion_requerida = ?, anios_experiencia_minimos = ?, vacantes = ?, fecha_inicio = ?, fecha_cierre = ? WHERE id = ?',
      [d.puesto, d.area_id ?? null, d.descripcion ?? null, d.formacion_requerida ?? null, d.anios_experiencia_minimos, d.vacantes, d.fecha_inicio, d.fecha_cierre, id], conexion);
    await guardarRequisitos(conexion, id, d.requisitos);
  });
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'convocatorias', entidadId: id });
  res.json({ mensaje: 'Convocatoria actualizada' });
}

export async function publicar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const conv = await consultarUno<any>('SELECT estado, fecha_cierre FROM convocatorias WHERE id = ?', [id]);
  if (!conv) throw noEncontrado('Convocatoria');
  if (conv.estado !== 'borrador') throw conflicto('Solo se pueden publicar convocatorias en borrador');
  const n = await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM requisitos_convocatoria WHERE convocatoria_id = ?', [id]);
  if (Number(n?.n) < 1) throw new ErrorHttp(400, 'Defina al menos un requisito antes de publicar la convocatoria');
  if (aFechaSql(new Date(conv.fecha_cierre)) < aFechaSql(new Date())) throw new ErrorHttp(400, 'La fecha de cierre ya pasó. Edite las fechas antes de publicar');
  await ejecutar("UPDATE convocatorias SET estado = 'publicada' WHERE id = ?", [id]);
  await registrarAuditoria({ req, accion: 'publicar', entidad: 'convocatorias', entidadId: id });
  res.json({ mensaje: 'Convocatoria publicada' });
}

export async function cerrar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const conv = await consultarUno<any>('SELECT estado FROM convocatorias WHERE id = ?', [id]);
  if (!conv) throw noEncontrado('Convocatoria');
  if (conv.estado !== 'publicada') throw conflicto('Solo se pueden cerrar convocatorias publicadas');
  await ejecutar("UPDATE convocatorias SET estado = 'cerrada' WHERE id = ?", [id]);
  await registrarAuditoria({ req, accion: 'cerrar', entidad: 'convocatorias', entidadId: id });
  res.json({ mensaje: 'Convocatoria cerrada' });
}

export async function listarPostulaciones(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  res.json(await consultar(
    `SELECT pl.id, pl.estado, pl.creado_en, po.id AS postulante_id, CONCAT(po.nombres, ' ', po.apellidos) AS postulante, pl.curriculo_id
       FROM postulaciones pl JOIN postulantes po ON po.id = pl.postulante_id WHERE pl.convocatoria_id = ? ORDER BY pl.creado_en DESC`, [id]));
}
