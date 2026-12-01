import fs from 'fs';
import { Request, Response } from 'express';
import PDFDocument from 'pdfkit';
import { COLOR_PDF, dibujarCabecera, dibujarPies } from '../utilidades/pdf';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { idEntero } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { cambiarEstado, crearTramite, ETIQUETAS_ESTADO, registrarHistorial } from '../servicios/tramites.servicio';
import { subirDocumento } from '../servicios/documentos.servicio';
import { registrarCurriculo } from '../servicios/seleccion.servicio';
import { rutaSegura } from '../utilidades/archivos';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';

async function ciudadanoActual(req: Request) {
  const c = await consultarUno<any>('SELECT * FROM ciudadanos WHERE usuario_id = ?', [req.usuario!.id]);
  if (!c) throw new ErrorHttp(403, 'Su cuenta no tiene un perfil de ciudadano asociado');
  return c;
}

async function tramiteDelCiudadano(req: Request, tramiteId: number) {
  const c = await ciudadanoActual(req);
  const t = await consultarUno<any>('SELECT * FROM tramites WHERE id = ? AND ciudadano_id = ? AND anulado = 0', [tramiteId, c.id]);
  if (!t) throw noEncontrado('Trámite');
  return { ciudadano: c, tramite: t };
}

export async function perfil(req: Request, res: Response) {
  const { id: _i, usuario_id: _u, es_sintetico: _s, ...c } = await ciudadanoActual(req);
  res.json(c);
}

export async function misTramites(req: Request, res: Response) {
  const c = await ciudadanoActual(req);
  res.json(await consultar(
    `SELECT t.id, t.codigo, t.codigo_seguimiento, t.asunto, t.estado, t.fecha_registro, t.fecha_limite, ct.nombre AS categoria,
            DATEDIFF(t.fecha_limite, UTC_DATE()) AS dias_restantes,
            (SELECT p.dias_estimados FROM predicciones_ml p WHERE p.tramite_id = t.id ORDER BY p.id DESC LIMIT 1) AS dias_estimados
       FROM tramites t JOIN categorias_tramites ct ON ct.id = t.categoria_id WHERE t.ciudadano_id = ? AND t.anulado = 0 ORDER BY t.fecha_registro DESC`, [c.id]));
}

export async function presentarTramite(req: Request, res: Response) {
  const c = await ciudadanoActual(req);
  const d = z.object({
    categoria_id: idEntero,
    asunto: z.string().trim().min(5, 'El asunto debe tener al menos 5 caracteres').max(200),
    descripcion: z.string().trim().max(5000).optional().nullable(),
  }).parse(req.body);
  // El ciudadano no define complejidad ni plazo: los fija la categoría.
  const r = await crearTramite({ ciudadano_id: c.id, categoria_id: d.categoria_id, asunto: d.asunto, descripcion: d.descripcion }, req.usuario!.id, true);
  await registrarAuditoria({ req, accion: 'presentar_tramite', entidad: 'tramites', entidadId: r.id });
  res.status(201).json(r);
}

export async function detalleTramite(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { tramite } = await tramiteDelCiudadano(req, id);
  const categoria = await consultarUno<any>('SELECT nombre, plazo_dias, documentos_requeridos FROM categorias_tramites WHERE id = ?', [tramite.categoria_id]);
  const historial = await consultar('SELECT fecha, accion, estado_anterior, estado_nuevo, detalle FROM historial_tramites WHERE tramite_id = ? AND visible_ciudadano = 1 ORDER BY fecha DESC, id DESC', [id]);
  const documentos = await consultar('SELECT id, tipo_documento, nombre_original, version, observado, observacion, creado_en FROM documentos WHERE tramite_id = ? AND visible_ciudadano = 1 ORDER BY creado_en DESC', [id]);
  const pred = await consultarUno<any>('SELECT dias_estimados FROM predicciones_ml WHERE tramite_id = ? ORDER BY id DESC LIMIT 1', [id]);
  const aprobado = await consultarUno('SELECT id FROM historial_tramites WHERE tramite_id = ? AND estado_nuevo = ? LIMIT 1', [id, 'aprobado']);
  const satisfaccion = await consultarUno('SELECT puntaje FROM encuestas_satisfaccion WHERE tramite_id = ?', [id]);
  res.json({
    id: tramite.id, codigo: tramite.codigo, codigo_seguimiento: tramite.codigo_seguimiento, asunto: tramite.asunto, descripcion: tramite.descripcion,
    estado: tramite.estado, estado_etiqueta: ETIQUETAS_ESTADO[tramite.estado as keyof typeof ETIQUETAS_ESTADO],
    fecha_registro: tramite.fecha_registro, fecha_limite: tramite.fecha_limite, observaciones: tramite.observaciones,
    categoria: categoria?.nombre, plazo_dias: categoria?.plazo_dias,
    tiempo_estimado_dias: pred?.dias_estimados ?? null,
    aviso_estimado: 'El tiempo estimado es una referencia calculada automáticamente; no constituye un compromiso de plazo.',
    puede_subsanar: ['observado', 'pendiente_subsanacion'].includes(tramite.estado),
    puede_descargar_constancia: tramite.estado === 'finalizado' && !!aprobado,
    puede_calificar: tramite.estado === 'finalizado' && !satisfaccion,
    historial, documentos,
  });
}

export async function adjuntarDocumento(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  if (!req.file) throw new ErrorHttp(400, 'Debe adjuntar un archivo (campo "archivo")');
  const { tramite } = await tramiteDelCiudadano(req, id);
  if (['finalizado', 'rechazado', 'aprobado'].includes(tramite.estado)) throw conflicto('Este trámite ya no admite nuevos documentos');
  const r = await subirDocumento({ tramiteId: id, contenido: req.file.buffer, nombreOriginal: req.file.originalname, subidoPor: req.usuario!.id });
  await registrarAuditoria({ req, accion: 'adjuntar_documento_portal', entidad: 'documentos', entidadId: r.id });
  res.status(201).json(r);
}

/** Subsanación: el ciudadano reemplaza el documento observado con una nueva versión y el trámite vuelve a evaluación. */
export async function subsanar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  if (!req.file) throw new ErrorHttp(400, 'Debe adjuntar el documento corregido (campo "archivo")');
  const { documento_observado_id } = z.object({ documento_observado_id: z.coerce.number().int().positive().optional() }).parse(req.body);
  const { tramite } = await tramiteDelCiudadano(req, id);
  if (!['observado', 'pendiente_subsanacion'].includes(tramite.estado)) throw conflicto('El trámite no tiene observaciones por subsanar');
  if (documento_observado_id) {
    const doc = await consultarUno('SELECT id FROM documentos WHERE id = ? AND tramite_id = ?', [documento_observado_id, id]);
    if (!doc) throw noEncontrado('Documento observado');
  }
  const r = await subirDocumento({ tramiteId: id, contenido: req.file.buffer, nombreOriginal: req.file.originalname, subidoPor: req.usuario!.id, documentoOrigenId: documento_observado_id ?? null });
  if (documento_observado_id) await ejecutar('UPDATE documentos SET observado = 0 WHERE id = ? OR documento_origen_id = ?', [documento_observado_id, documento_observado_id]);
  if (tramite.estado === 'observado') await cambiarEstado(id, 'pendiente_subsanacion', 'El ciudadano presentó la subsanación', req.usuario!);
  await cambiarEstado(id, 'en_evaluacion', 'Subsanación recibida; vuelve a evaluación', req.usuario!);
  await registrarAuditoria({ req, accion: 'subsanar', entidad: 'tramites', entidadId: id });
  res.status(201).json({ ...r, mensaje: 'Subsanación recibida. Su trámite vuelve a evaluación' });
}

export async function archivoDocumento(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const c = await ciudadanoActual(req);
  const doc = await consultarUno<any>(
    `SELECT d.* FROM documentos d JOIN tramites t ON t.id = d.tramite_id WHERE d.id = ? AND t.ciudadano_id = ? AND d.visible_ciudadano = 1`, [id, c.id]);
  if (!doc) throw noEncontrado('Documento');
  const ruta = rutaSegura('documentos', doc.nombre_almacenado);
  if (!fs.existsSync(ruta)) throw noEncontrado('Archivo del documento');
  await registrarAuditoria({ req, accion: 'descargar_portal', entidad: 'documentos', entidadId: id });
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(doc.nombre_original)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(ruta).pipe(res);
}

/** Constancia de seguimiento en PDF, disponible solo para trámites aprobados y finalizados. */
export async function constancia(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { ciudadano, tramite } = await tramiteDelCiudadano(req, id);
  const aprobado = await consultarUno('SELECT id FROM historial_tramites WHERE tramite_id = ? AND estado_nuevo = ? LIMIT 1', [id, 'aprobado']);
  if (tramite.estado !== 'finalizado' || !aprobado) throw conflicto('La constancia solo está disponible para trámites aprobados y finalizados');
  const categoria = await consultarUno<any>('SELECT nombre FROM categorias_tramites WHERE id = ?', [tramite.categoria_id]);
  const inst = await consultarUno<{ valor: string }>("SELECT valor FROM configuracion WHERE clave = 'institucion.nombre'");
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="constancia-${tramite.codigo}.pdf"`);
  const nombreInst = inst?.valor ?? 'Municipalidad de Yau';
  const pdf = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 50, right: 50 }, bufferPages: true });
  pdf.pipe(res);
  dibujarCabecera(pdf, nombreInst, 'Constancia de trámite finalizado', `Código ${tramite.codigo}`);
  const fecha = (v: any) => (v ? new Date(v).toLocaleDateString('es-PE', { timeZone: 'UTC' }) : '-');
  const filas: [string, string][] = [
    ['Código de trámite', tramite.codigo], ['Solicitante', `${ciudadano.nombres} ${ciudadano.apellidos}`], ['Tipo de trámite', categoria?.nombre ?? '-'], ['Asunto', tramite.asunto],
    ['Fecha de registro', fecha(tramite.fecha_registro)], ['Fecha de finalización', fecha(tramite.fecha_finalizacion)], ['Resultado', 'Aprobado'],
  ];
  let y = pdf.y;
  filas.forEach(([e, v], i) => {
    if (i % 2 === 0) pdf.rect(50, y - 4, pdf.page.width - 100, 30).fill(COLOR_PDF.suave);
    pdf.fillColor(COLOR_PDF.gris).font('Helvetica').fontSize(9).text(e.toUpperCase(), 62, y, { characterSpacing: 0.6 });
    pdf.fillColor(COLOR_PDF.texto).font('Helvetica-Bold').fontSize(11).text(v, 62, y + 11, { width: pdf.page.width - 124 });
    y += 34;
  });
  pdf.fillColor(COLOR_PDF.gris).font('Helvetica').fontSize(9).text('Documento generado automáticamente por el sistema de gestión municipal como constancia de seguimiento. No reemplaza el acto administrativo ni el certificado oficial que corresponda.', 50, y + 14, { width: pdf.page.width - 100, align: 'left' });
  dibujarPies(pdf, nombreInst, 'Constancia de seguimiento');
  pdf.end();
  await registrarAuditoria({ req, accion: 'descargar_constancia', entidad: 'tramites', entidadId: id });
}

export async function calificar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { puntaje, comentario } = z.object({ puntaje: z.number().int().min(1).max(5), comentario: z.string().trim().max(500).optional().nullable() }).parse(req.body);
  const { tramite } = await tramiteDelCiudadano(req, id);
  if (tramite.estado !== 'finalizado') throw conflicto('Solo puede calificar trámites finalizados');
  if (await consultarUno('SELECT id FROM encuestas_satisfaccion WHERE tramite_id = ?', [id])) throw conflicto('Este trámite ya fue calificado');
  await ejecutar('INSERT INTO encuestas_satisfaccion (tramite_id, puntaje, comentario) VALUES (?, ?, ?)', [id, puntaje, comentario ?? null]);
  await registrarHistorial(undefined, id, req.usuario!.id, 'calificacion', 'El ciudadano calificó la atención', null, null, false);
  res.status(201).json({ mensaje: 'Gracias por calificar la atención' });
}

// ---------------------------------------------------------------------
// Portal del postulante
// ---------------------------------------------------------------------
async function postulanteActual(req: Request) {
  const p = await consultarUno<any>('SELECT * FROM postulantes WHERE usuario_id = ?', [req.usuario!.id]);
  if (!p) throw new ErrorHttp(403, 'Su cuenta no tiene un perfil de postulante asociado');
  return p;
}

export async function misPostulaciones(req: Request, res: Response) {
  const p = await postulanteActual(req);
  // Por equidad y transparencia, el postulante ve su estado y observaciones humanas, no el puntaje algorítmico.
  res.json(await consultar(
    `SELECT pl.id, pl.estado, pl.creado_en, c.codigo, c.puesto, c.fecha_cierre,
            (SELECT cv.nombre_original FROM curriculos cv WHERE cv.id = pl.curriculo_id) AS curriculo
       FROM postulaciones pl JOIN convocatorias c ON c.id = pl.convocatoria_id WHERE pl.postulante_id = ? ORDER BY pl.creado_en DESC`, [p.id]));
}

export async function postular(req: Request, res: Response) {
  if (!req.file) throw new ErrorHttp(400, 'Debe adjuntar su currículo en PDF o DOCX (campo "archivo")');
  const { convocatoria_id } = z.object({ convocatoria_id: idEntero }).parse(req.body);
  const p = await postulanteActual(req);
  const r = await registrarCurriculo({ postulanteId: p.id, convocatoriaId: convocatoria_id, contenido: req.file.buffer, nombreOriginal: req.file.originalname, usuarioId: req.usuario!.id });
  await registrarAuditoria({ req, accion: 'postular', entidad: 'postulaciones', entidadId: r.postulacionId });
  res.status(201).json({ postulacion_id: r.postulacionId, mensaje: 'Postulación registrada correctamente', procesamiento: r.procesamiento.estado });
}

export async function historialPostulacion(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const p = await postulanteActual(req);
  const pl = await consultarUno('SELECT id FROM postulaciones WHERE id = ? AND postulante_id = ?', [id, p.id]);
  if (!pl) throw noEncontrado('Postulación');
  res.json(await consultar('SELECT estado_nuevo, fecha FROM historial_seleccion WHERE postulacion_id = ? ORDER BY id DESC', [id]));
}
