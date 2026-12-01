import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { ESTADOS_POSTULACION } from '../tipos';
import { idEntero } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { notificar } from '../servicios/notificaciones.servicio';
import {
  analizarConvocatoria,
  analizarPostulacion,
  ETIQUETAS_POSTULACION,
  formatearResultado,
  registrarHistorialSeleccion,
  TRANSICIONES_POSTULACION,
} from '../servicios/seleccion.servicio';
import { ml } from '../servicios/ml.cliente';
import { ErrorHttp, noEncontrado } from '../utilidades/errores';
import { analizarJson } from '../utilidades/json';

/** Resultados ordenados por coincidencia. El porcentaje es coincidencia con requisitos, no probabilidad de contratación. */
export async function resultados(req: Request, res: Response) {
  const convocatoriaId = idEntero.parse(req.params.id);
  const conv = await consultarUno<any>('SELECT id, codigo, puesto FROM convocatorias WHERE id = ?', [convocatoriaId]);
  if (!conv) throw noEncontrado('Convocatoria');
  const filas = await consultar<any>(
    `SELECT pl.id AS postulacion_id, pl.estado, po.id AS postulante_id, CONCAT(po.nombres, ' ', po.apellidos) AS postulante,
            c.id AS curriculo_id, c.usado_ocr, c.estado_procesamiento,
            r.porcentaje_coincidencia, r.similitud_tfidf, r.formacion_encontrada, r.anios_experiencia_detectados, r.habilidades_identificadas,
            r.requisitos_cumplidos, r.requisitos_pendientes, r.perfil_clasificado, r.justificacion, r.creado_en AS analizado_en,
            (SELECT COUNT(*) FROM evaluaciones_curriculos e WHERE e.postulacion_id = pl.id) AS evaluaciones_humanas,
            (SELECT AVG(e.puntaje) FROM evaluaciones_curriculos e WHERE e.postulacion_id = pl.id) AS puntaje_humano
       FROM postulaciones pl
       JOIN postulantes po ON po.id = pl.postulante_id
       LEFT JOIN curriculos c ON c.id = pl.curriculo_id
       LEFT JOIN resultados_ml r ON r.curriculo_id = pl.curriculo_id AND r.convocatoria_id = pl.convocatoria_id
      WHERE pl.convocatoria_id = ?
      ORDER BY r.porcentaje_coincidencia IS NULL, r.porcentaje_coincidencia DESC, po.apellidos`, [convocatoriaId]);
  res.json({
    convocatoria: conv,
    aviso: 'El porcentaje indica coincidencia con los requisitos de la convocatoria. No es una probabilidad de contratación ni sustituye la evaluación humana.',
    datos: filas.map((f) => ({
      ...formatearResultado(f),
      puntaje_humano: f.puntaje_humano === null ? null : Number(Number(f.puntaje_humano).toFixed(1)),
    })),
  });
}

export async function analizarTodos(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  if (!(await consultarUno('SELECT id FROM convocatorias WHERE id = ?', [id]))) throw noEncontrado('Convocatoria');
  const r = await analizarConvocatoria(id);
  await registrarAuditoria({ req, accion: 'analizar_convocatoria', entidad: 'convocatorias', entidadId: id, cambios: { analizados: r.analizados, errores: r.errores.length } });
  res.json(r);
}

export async function analizarUno(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const r = await analizarPostulacion(id);
  await registrarAuditoria({ req, accion: 'analizar_postulacion', entidad: 'postulaciones', entidadId: id });
  res.json(r);
}

export async function detallePostulacion(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const p = await consultarUno<any>(
    `SELECT pl.id, pl.estado, pl.creado_en, pl.convocatoria_id, pl.curriculo_id, c.codigo, c.puesto,
            po.id AS postulante_id, po.nombres, po.apellidos, po.correo, po.telefono
       FROM postulaciones pl JOIN convocatorias c ON c.id = pl.convocatoria_id JOIN postulantes po ON po.id = pl.postulante_id WHERE pl.id = ?`, [id]);
  if (!p) throw noEncontrado('Postulación');
  const cv = p.curriculo_id ? await consultarUno<any>('SELECT id, nombre_original, usado_ocr, datos_extraidos, estado_procesamiento, error_procesamiento FROM curriculos WHERE id = ?', [p.curriculo_id]) : null;
  const resultado = p.curriculo_id ? await consultarUno<any>('SELECT * FROM resultados_ml WHERE curriculo_id = ? AND convocatoria_id = ?', [p.curriculo_id, p.convocatoria_id]) : null;
  const evaluaciones = await consultar('SELECT e.id, e.puntaje, e.recomendacion, e.observaciones, e.creado_en, CONCAT(u.nombres, " ", u.apellidos) AS evaluador FROM evaluaciones_curriculos e LEFT JOIN usuarios u ON u.id = e.evaluador_id WHERE e.postulacion_id = ? ORDER BY e.id DESC', [id]);
  const entrevistas = await consultar('SELECT e.id, e.fecha_hora, e.lugar, e.resultado, e.observaciones, CONCAT(u.nombres, " ", u.apellidos) AS entrevistador FROM entrevistas e LEFT JOIN usuarios u ON u.id = e.entrevistador_id WHERE e.postulacion_id = ? ORDER BY e.fecha_hora DESC', [id]);
  const historial = await consultar('SELECT h.estado_anterior, h.estado_nuevo, h.observacion, h.fecha, CONCAT(u.nombres, " ", u.apellidos) AS usuario FROM historial_seleccion h LEFT JOIN usuarios u ON u.id = h.usuario_id WHERE h.postulacion_id = ? ORDER BY h.id DESC', [id]);
  await registrarAuditoria({ req, accion: 'consulta_detalle', entidad: 'postulaciones', entidadId: id });
  res.json({
    ...p,
    transiciones_permitidas: TRANSICIONES_POSTULACION[p.estado as keyof typeof TRANSICIONES_POSTULACION].map((e) => ({ valor: e, etiqueta: ETIQUETAS_POSTULACION[e] })),
    curriculo: cv ? { ...cv, datos_extraidos: analizarJson(cv.datos_extraidos, {}) } : null,
    resultado: resultado ? formatearResultado(resultado) : null,
    evaluaciones,
    entrevistas,
    historial,
  });
}

export async function cambiarEstado(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { estado, observacion } = z.object({ estado: z.enum(ESTADOS_POSTULACION), observacion: z.string().trim().max(500).optional().nullable() }).parse(req.body);
  const p = await consultarUno<any>('SELECT pl.id, pl.estado, po.usuario_id, c.puesto FROM postulaciones pl JOIN postulantes po ON po.id = pl.postulante_id JOIN convocatorias c ON c.id = pl.convocatoria_id WHERE pl.id = ?', [id]);
  if (!p) throw noEncontrado('Postulación');
  const actual = p.estado as keyof typeof TRANSICIONES_POSTULACION;
  if (!TRANSICIONES_POSTULACION[actual].includes(estado)) {
    throw new ErrorHttp(400, `No se puede pasar de "${ETIQUETAS_POSTULACION[actual]}" a "${ETIQUETAS_POSTULACION[estado]}". Permitidos: ${TRANSICIONES_POSTULACION[actual].map((e) => ETIQUETAS_POSTULACION[e]).join(', ') || 'ninguno'}`);
  }
  if (['preseleccionado', 'seleccionado'].includes(estado)) {
    // El algoritmo nunca decide: se exige al menos una evaluación humana registrada.
    const n = await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM evaluaciones_curriculos WHERE postulacion_id = ? AND evaluador_id IS NOT NULL', [id]);
    if (Number(n?.n) < 1) throw new ErrorHttp(400, 'Para avanzar a esta etapa debe existir al menos una evaluación humana registrada. El resultado del algoritmo es solo de apoyo');
  }
  if (['seleccionado', 'no_seleccionado'].includes(estado) && (!observacion || observacion.length < 5)) {
    throw new ErrorHttp(400, 'Registre el sustento de la decisión (mínimo 5 caracteres)');
  }
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE postulaciones SET estado = ? WHERE id = ?', [estado, id], conexion);
  });
  await registrarHistorialSeleccion(id, req.usuario!.id, actual, estado, observacion ?? null);
  if (p.usuario_id) {
    await notificar({ usuarioId: p.usuario_id, canal: 'portal' }, { evento: 'cambio_estado_postulacion', titulo: `Su postulación: ${ETIQUETAS_POSTULACION[estado]}`, mensaje: `Su postulación al puesto "${p.puesto}" cambió a "${ETIQUETAS_POSTULACION[estado]}".` });
  }
  await registrarAuditoria({ req, accion: 'cambio_estado_postulacion', entidad: 'postulaciones', entidadId: id, cambios: { de: actual, a: estado } });
  res.json({ estado_anterior: actual, estado_nuevo: estado });
}

export async function registrarEvaluacion(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = z.object({
    puntaje: z.number().int().min(0).max(100).optional().nullable(),
    recomendacion: z.enum(['avanza', 'no_avanza', 'pendiente']),
    observaciones: z.string().trim().min(5, 'Registre una observación (mínimo 5 caracteres)').max(2000),
  }).parse(req.body);
  if (!(await consultarUno('SELECT id FROM postulaciones WHERE id = ?', [id]))) throw noEncontrado('Postulación');
  const r = await ejecutar('INSERT INTO evaluaciones_curriculos (postulacion_id, evaluador_id, puntaje, recomendacion, observaciones) VALUES (?, ?, ?, ?, ?)', [id, req.usuario!.id, d.puntaje ?? null, d.recomendacion, d.observaciones]);
  await registrarAuditoria({ req, accion: 'evaluar', entidad: 'postulaciones', entidadId: id, cambios: { recomendacion: d.recomendacion, puntaje: d.puntaje } });
  res.status(201).json({ id: r.insertId });
}

export async function programarEntrevista(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = z.object({ fecha_hora: z.string().min(10), lugar: z.string().trim().max(160).optional().nullable() }).parse(req.body);
  const fecha = new Date(d.fecha_hora);
  if (Number.isNaN(fecha.getTime())) throw new ErrorHttp(400, 'Fecha y hora inválidas');
  if (!(await consultarUno('SELECT id FROM postulaciones WHERE id = ?', [id]))) throw noEncontrado('Postulación');
  const r = await ejecutar('INSERT INTO entrevistas (postulacion_id, entrevistador_id, fecha_hora, lugar) VALUES (?, ?, ?, ?)', [id, req.usuario!.id, fecha, d.lugar ?? null]);
  await registrarAuditoria({ req, accion: 'programar_entrevista', entidad: 'postulaciones', entidadId: id });
  res.status(201).json({ id: r.insertId });
}

export async function resultadoEntrevista(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = z.object({ resultado: z.enum(['pendiente', 'favorable', 'desfavorable']), observaciones: z.string().trim().max(2000).optional().nullable() }).parse(req.body);
  const r = await ejecutar('UPDATE entrevistas SET resultado = ?, observaciones = ? WHERE id = ?', [d.resultado, d.observaciones ?? null, id]);
  if (!r.affectedRows) throw noEncontrado('Entrevista');
  await registrarAuditoria({ req, accion: 'resultado_entrevista', entidad: 'entrevistas', entidadId: id, cambios: d });
  res.json({ mensaje: 'Resultado de entrevista registrado' });
}

/** Similitud entre currículos de una convocatoria (apoyo para detectar copias o perfiles equivalentes). */
export async function similitud(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const cvs = await consultar<any>(
    `SELECT c.id, c.texto_extraido AS texto, CONCAT(p.nombres, ' ', p.apellidos) AS postulante
       FROM curriculos c JOIN postulaciones pl ON pl.curriculo_id = c.id JOIN postulantes p ON p.id = c.postulante_id
      WHERE c.convocatoria_id = ? AND c.texto_extraido IS NOT NULL`, [id]);
  if (cvs.length < 2) return res.json({ pares: [], mensaje: 'Se necesitan al menos 2 currículos procesados' });
  const r = await ml.similitudCurriculos({ curriculos: cvs.map((c) => ({ id: c.id, nombre: c.postulante, texto: c.texto })) });
  res.json(r);
}

export async function panel(_req: Request, res: Response) {
  const fila = await consultarUno<any>(
    `SELECT (SELECT COUNT(*) FROM convocatorias WHERE estado = 'publicada') AS abiertas,
            (SELECT COUNT(*) FROM convocatorias WHERE estado = 'cerrada') AS cerradas,
            (SELECT COUNT(*) FROM postulantes) AS postulantes,
            (SELECT COUNT(*) FROM curriculos) AS curriculos,
            (SELECT COUNT(DISTINCT curriculo_id) FROM resultados_ml) AS evaluados,
            (SELECT COUNT(*) FROM postulaciones WHERE estado = 'preseleccionado') AS preseleccionados,
            (SELECT COUNT(*) FROM postulaciones WHERE estado = 'en_evaluacion') AS en_evaluacion`);
  const porConvocatoria = await consultar<any>(
    `SELECT c.codigo, c.puesto, COUNT(pl.id) AS postulantes,
            SUM(pl.estado = 'preseleccionado') AS preseleccionados, SUM(pl.estado = 'seleccionado') AS seleccionados,
            SUM(pl.estado = 'no_seleccionado') AS no_seleccionados, ROUND(AVG(r.porcentaje_coincidencia), 1) AS coincidencia_promedio
       FROM convocatorias c LEFT JOIN postulaciones pl ON pl.convocatoria_id = c.id
       LEFT JOIN resultados_ml r ON r.curriculo_id = pl.curriculo_id AND r.convocatoria_id = c.id
      GROUP BY c.id ORDER BY c.id DESC LIMIT 12`);
  const num = (v: unknown) => Number(v ?? 0);
  const porEstado = await consultar('SELECT estado, COUNT(*) AS total FROM postulaciones GROUP BY estado');
  res.json({
    indicadores: Object.fromEntries(Object.entries(fila).map(([k, v]) => [k, num(v)])),
    por_convocatoria: porConvocatoria.map((f) => ({ ...f, postulantes: num(f.postulantes), preseleccionados: num(f.preseleccionados), seleccionados: num(f.seleccionados), no_seleccionados: num(f.no_seleccionados), coincidencia_promedio: f.coincidencia_promedio === null ? null : Number(f.coincidencia_promedio) })),
    por_estado: porEstado,
  });
}
