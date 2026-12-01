import fs from 'fs';
import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { idEntero, paginacion } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { subirDocumento, TIPOS_DOCUMENTO } from '../servicios/documentos.servicio';
import { filtroAlcance, registrarHistorial, verificarAccesoTramite } from '../servicios/tramites.servicio';
import { notificarTramite } from '../servicios/notificaciones.servicio';
import { rutaSegura } from '../utilidades/archivos';
import { ErrorHttp, noEncontrado } from '../utilidades/errores';
import { tieneAlcanceDeArea } from '../middleware/autenticacion';

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const filtros = z.object({
    busqueda: z.string().trim().max(120).optional(),
    tramite_id: z.coerce.number().int().positive().optional(),
    tipo: z.enum(TIPOS_DOCUMENTO).optional(),
    observado: z.enum(['true', 'false']).optional(),
  }).parse(req.query);
  const alcance = filtroAlcance(req.usuario!, 't');
  const condiciones = ['1=1'];
  const parametros: unknown[] = [];
  if (tieneAlcanceDeArea(req.usuario!)) { condiciones.push('(d.tramite_id IS NULL OR t.area_id = ?)'); parametros.push(...alcance.parametros); }
  if (filtros.tramite_id) { condiciones.push('d.tramite_id = ?'); parametros.push(filtros.tramite_id); }
  if (filtros.tipo) { condiciones.push('d.tipo_documento = ?'); parametros.push(filtros.tipo); }
  if (filtros.observado) { condiciones.push('d.observado = ?'); parametros.push(filtros.observado === 'true' ? 1 : 0); }
  let relevancia = '0';
  if (filtros.busqueda) {
    condiciones.push('(MATCH(d.nombre_original, d.texto_extraido) AGAINST (? IN NATURAL LANGUAGE MODE) OR d.nombre_original LIKE ? OR d.texto_extraido LIKE ?)');
    parametros.push(filtros.busqueda, `%${filtros.busqueda}%`, `%${filtros.busqueda}%`);
    relevancia = 'MATCH(d.nombre_original, d.texto_extraido) AGAINST (?)';
  }
  const donde = condiciones.join(' AND ');
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM documentos d LEFT JOIN tramites t ON t.id = d.tramite_id WHERE ${donde}`, parametros))!.total;
  const datos = await consultar(
    `SELECT d.id, d.tramite_id, t.codigo AS tramite_codigo, d.tipo_documento, d.clasificacion_automatica, d.nombre_original, d.mime,
            d.tamano_bytes, d.version, d.observado, d.observacion, d.usado_ocr, d.creado_en, d.es_sintetico,
            ${filtros.busqueda ? `SUBSTRING(d.texto_extraido, GREATEST(1, LOCATE(?, d.texto_extraido) - 60), 200)` : 'NULL'} AS fragmento
       FROM documentos d LEFT JOIN tramites t ON t.id = d.tramite_id
      WHERE ${donde}
      ORDER BY ${filtros.busqueda ? `${relevancia} DESC,` : ''} d.creado_en DESC LIMIT ? OFFSET ?`,
    [...(filtros.busqueda ? [filtros.busqueda] : []), ...parametros, ...(filtros.busqueda ? [filtros.busqueda] : []), limite, (pagina - 1) * limite],
  );
  res.json({ total, pagina, limite, datos });
}

export async function subir(req: Request, res: Response) {
  if (!req.file) throw new ErrorHttp(400, 'Debe adjuntar un archivo (campo "archivo")');
  const cuerpo = z.object({
    tramite_id: z.coerce.number().int().positive().optional(),
    tipo_documento: z.enum(TIPOS_DOCUMENTO).optional(),
    documento_origen_id: z.coerce.number().int().positive().optional(),
    visible_ciudadano: z.enum(['true', 'false']).optional(),
  }).parse(req.body);
  if (cuerpo.tramite_id) await verificarAccesoTramite(req.usuario!, cuerpo.tramite_id);
  const r = await subirDocumento({
    tramiteId: cuerpo.tramite_id ?? null,
    contenido: req.file.buffer,
    nombreOriginal: req.file.originalname,
    tipoDocumento: cuerpo.tipo_documento,
    documentoOrigenId: cuerpo.documento_origen_id ?? null,
    subidoPor: req.usuario!.id,
    visibleCiudadano: cuerpo.visible_ciudadano !== 'false',
  });
  await registrarAuditoria({ req, accion: 'subir', entidad: 'documentos', entidadId: r.id, cambios: { tramite_id: cuerpo.tramite_id, version: r.version } });
  res.status(201).json(r);
}

async function cargarConAcceso(req: Request, id: number) {
  const doc = await consultarUno<any>('SELECT * FROM documentos WHERE id = ?', [id]);
  if (!doc) throw noEncontrado('Documento');
  if (doc.tramite_id) await verificarAccesoTramite(req.usuario!, doc.tramite_id);
  return doc;
}

export async function obtenerArchivo(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const descargar = req.query.descargar === 'true';
  if (descargar && !req.usuario!.permisos.includes('documentos.descargar')) throw new ErrorHttp(403, 'No tiene permiso para descargar documentos');
  const doc = await cargarConAcceso(req, id);
  const ruta = rutaSegura('documentos', doc.nombre_almacenado);
  if (!fs.existsSync(ruta)) throw noEncontrado('Archivo físico del documento');
  await registrarAuditoria({ req, accion: descargar ? 'descargar' : 'visualizar', entidad: 'documentos', entidadId: id });
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('Content-Disposition', `${descargar ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(doc.nombre_original)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(ruta).pipe(res);
}

export async function obtenerDetalle(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const doc = await cargarConAcceso(req, id);
  const versiones = await consultar(
    'SELECT id, version, nombre_original, creado_en FROM documentos WHERE id = ? OR documento_origen_id = ? OR id = ? OR (documento_origen_id IS NOT NULL AND documento_origen_id = ?) ORDER BY version',
    [doc.documento_origen_id ?? doc.id, doc.documento_origen_id ?? doc.id, doc.documento_origen_id ?? doc.id, doc.documento_origen_id ?? doc.id],
  );
  const duplicados = await consultar('SELECT id, tramite_id, nombre_original FROM documentos WHERE hash_sha256 = ? AND id <> ?', [doc.hash_sha256, id]);
  const { nombre_almacenado: _n, texto_extraido, ...resto } = doc;
  res.json({ ...resto, texto_extraido: texto_extraido ? String(texto_extraido).slice(0, 5000) : null, versiones, duplicados });
}

export async function observar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { observacion } = z.object({ observacion: z.string().trim().min(5).max(500) }).parse(req.body);
  const doc = await cargarConAcceso(req, id);
  await ejecutar('UPDATE documentos SET observado = 1, observacion = ? WHERE id = ?', [observacion, id]);
  if (doc.tramite_id) {
    await registrarHistorial(undefined, doc.tramite_id, req.usuario!.id, 'documento_observado', `Documento "${doc.nombre_original}" observado: ${observacion}`);
    await notificarTramite(doc.tramite_id, { evento: 'documento_observado', titulo: 'Documento observado', mensaje: `El documento "${doc.nombre_original}" fue observado: ${observacion}` });
  }
  await registrarAuditoria({ req, accion: 'observar', entidad: 'documentos', entidadId: id, cambios: { observacion } });
  res.json({ mensaje: 'Documento observado' });
}

export async function levantarObservacion(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  await cargarConAcceso(req, id);
  await ejecutar('UPDATE documentos SET observado = 0 WHERE id = ?', [id]);
  await registrarAuditoria({ req, accion: 'levantar_observacion', entidad: 'documentos', entidadId: id });
  res.json({ mensaje: 'Observación levantada' });
}

export async function clasificar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { tipo_documento } = z.object({ tipo_documento: z.enum(TIPOS_DOCUMENTO) }).parse(req.body);
  await cargarConAcceso(req, id);
  await ejecutar('UPDATE documentos SET tipo_documento = ? WHERE id = ?', [tipo_documento, id]);
  await registrarAuditoria({ req, accion: 'clasificar', entidad: 'documentos', entidadId: id, cambios: { tipo_documento } });
  res.json({ mensaje: 'Clasificación actualizada' });
}
