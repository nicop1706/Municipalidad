import fs from 'fs';
import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { enmascararDocumento, idEntero, paginacion, validarNumeroDocumento } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { formatearResultado, procesarCurriculo, registrarCurriculo } from '../servicios/seleccion.servicio';
import { rutaSegura } from '../utilidades/archivos';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';
import { analizarJson } from '../utilidades/json';

const esquemaPostulante = z.object({
  tipo_documento: z.enum(['DNI', 'CE', 'PASAPORTE']).default('DNI'),
  numero_documento: z.string().trim().min(6).max(15),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  correo: z.string().trim().email().max(160),
  telefono: z.string().trim().regex(/^[0-9+\- ]{6,20}$/, 'Teléfono inválido').optional().nullable(),
  consentimiento_datos: z.boolean(),
}).superRefine((d, ctx) => {
  const e = validarNumeroDocumento(d.tipo_documento, d.numero_documento);
  if (e) ctx.addIssue({ code: 'custom', path: ['numero_documento'], message: e });
});

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const { busqueda, convocatoria_id } = z.object({ busqueda: z.string().trim().max(100).optional(), convocatoria_id: z.coerce.number().int().positive().optional() }).parse(req.query);
  const cond = ['1=1'];
  const par: unknown[] = [];
  if (busqueda) { cond.push('(p.numero_documento = ? OR p.nombres LIKE ? OR p.apellidos LIKE ? OR p.correo LIKE ?)'); par.push(busqueda, `%${busqueda}%`, `%${busqueda}%`, `%${busqueda}%`); }
  if (convocatoria_id) { cond.push('EXISTS (SELECT 1 FROM postulaciones x WHERE x.postulante_id = p.id AND x.convocatoria_id = ?)'); par.push(convocatoria_id); }
  const donde = cond.join(' AND ');
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM postulantes p WHERE ${donde}`, par))!.total;
  const datos = await consultar<any>(
    `SELECT p.id, p.tipo_documento, p.numero_documento, p.nombres, p.apellidos, p.correo, p.es_sintetico,
            (SELECT COUNT(*) FROM postulaciones x WHERE x.postulante_id = p.id) AS postulaciones
       FROM postulantes p WHERE ${donde} ORDER BY p.apellidos, p.nombres LIMIT ? OFFSET ?`, [...par, limite, (pagina - 1) * limite]);
  res.json({ total, pagina, limite, datos: datos.map((d) => ({ ...d, numero_documento: enmascararDocumento(d.numero_documento) })) });
}

export async function obtener(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const postulante = await consultarUno<any>('SELECT * FROM postulantes WHERE id = ?', [id]);
  if (!postulante) throw noEncontrado('Postulante');
  const postulaciones = await consultar<any>(
    `SELECT pl.id, pl.estado, pl.creado_en, pl.convocatoria_id, c.codigo, c.puesto, pl.curriculo_id,
            r.porcentaje_coincidencia
       FROM postulaciones pl JOIN convocatorias c ON c.id = pl.convocatoria_id
       LEFT JOIN resultados_ml r ON r.curriculo_id = pl.curriculo_id AND r.convocatoria_id = pl.convocatoria_id
      WHERE pl.postulante_id = ? ORDER BY pl.creado_en DESC`, [id]);
  const habilidades = await consultar<{ nombre: string }>('SELECT h.nombre FROM postulante_habilidades ph JOIN habilidades h ON h.id = ph.habilidad_id WHERE ph.postulante_id = ? ORDER BY h.nombre', [id]);
  await registrarAuditoria({ req, accion: 'consulta_detalle', entidad: 'postulantes', entidadId: id });
  res.json({ postulante, postulaciones, habilidades: habilidades.map((h) => h.nombre) });
}

export async function crear(req: Request, res: Response) {
  const d = esquemaPostulante.parse(req.body);
  if (!d.consentimiento_datos) throw conflicto('Debe registrarse el consentimiento para el tratamiento de datos personales (Ley N.° 29733)');
  const ya = await consultarUno('SELECT id FROM postulantes WHERE tipo_documento = ? AND numero_documento = ?', [d.tipo_documento, d.numero_documento]);
  if (ya) throw conflicto('Ya existe un postulante con ese documento de identidad');
  const r = await ejecutar('INSERT INTO postulantes (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, consentimiento_datos) VALUES (?, ?, ?, ?, ?, ?, 1)', [d.tipo_documento, d.numero_documento, d.nombres, d.apellidos, d.correo.toLowerCase(), d.telefono ?? null]);
  await registrarAuditoria({ req, accion: 'crear', entidad: 'postulantes', entidadId: r.insertId });
  res.status(201).json({ id: r.insertId });
}

export async function cargarCurriculo(req: Request, res: Response) {
  if (!req.file) throw new ErrorHttp(400, 'Debe adjuntar el currículo (campo "archivo") en formato PDF o DOCX');
  const { postulante_id, convocatoria_id } = z.object({ postulante_id: idEntero, convocatoria_id: idEntero }).parse(req.body);
  const r = await registrarCurriculo({ postulanteId: postulante_id, convocatoriaId: convocatoria_id, contenido: req.file.buffer, nombreOriginal: req.file.originalname, usuarioId: req.usuario!.id });
  await registrarAuditoria({ req, accion: 'cargar_curriculo', entidad: 'curriculos', entidadId: r.curriculoId, cambios: { convocatoria_id, postulante_id } });
  res.status(201).json(r);
}

export async function reprocesar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  res.json(await procesarCurriculo(id));
}

export async function datosCurriculo(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const cv = await consultarUno<any>('SELECT id, postulante_id, convocatoria_id, nombre_original, mime, tamano_bytes, usado_ocr, datos_extraidos, estado_procesamiento, error_procesamiento, creado_en, SUBSTRING(texto_extraido, 1, 4000) AS texto FROM curriculos WHERE id = ?', [id]);
  if (!cv) throw noEncontrado('Currículo');
  const resultado = await consultarUno<any>('SELECT * FROM resultados_ml WHERE curriculo_id = ? AND convocatoria_id = ?', [id, cv.convocatoria_id]);
  res.json({ ...cv, datos_extraidos: analizarJson(cv.datos_extraidos, {}), resultado: resultado ? formatearResultado(resultado) : null });
}

export async function archivoCurriculo(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const descargar = req.query.descargar === 'true';
  const cv = await consultarUno<any>('SELECT * FROM curriculos WHERE id = ?', [id]);
  if (!cv) throw noEncontrado('Currículo');
  const ruta = rutaSegura('curriculos', cv.nombre_almacenado);
  if (!fs.existsSync(ruta)) throw noEncontrado('Archivo del currículo');
  await registrarAuditoria({ req, accion: descargar ? 'descargar' : 'visualizar', entidad: 'curriculos', entidadId: id });
  res.setHeader('Content-Type', cv.mime);
  res.setHeader('Content-Disposition', `${descargar ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(cv.nombre_original)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(ruta).pipe(res);
}
