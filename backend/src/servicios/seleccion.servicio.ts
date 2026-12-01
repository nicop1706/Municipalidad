import fs from 'fs';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { detectarTipoArchivo, guardarArchivo, rutaSegura, sanearNombreArchivo, sha256 } from '../utilidades/archivos';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';
import { aFechaSql } from '../utilidades/codigos';
import { analizarJson } from '../utilidades/json';
import { ml } from './ml.cliente';
import { notificar } from './notificaciones.servicio';
import { EstadoPostulacion } from '../tipos';

export const TRANSICIONES_POSTULACION: Record<EstadoPostulacion, EstadoPostulacion[]> = {
  postulado: ['en_revision', 'no_seleccionado'],
  en_revision: ['en_evaluacion', 'no_seleccionado'],
  en_evaluacion: ['preseleccionado', 'no_seleccionado'],
  preseleccionado: ['entrevista', 'no_seleccionado'],
  entrevista: ['seleccionado', 'no_seleccionado'],
  seleccionado: [],
  no_seleccionado: [],
};

export const ETIQUETAS_POSTULACION: Record<EstadoPostulacion, string> = {
  postulado: 'Postulado',
  en_revision: 'En revisión',
  en_evaluacion: 'En evaluación',
  preseleccionado: 'Preseleccionado',
  entrevista: 'Entrevista',
  seleccionado: 'Seleccionado',
  no_seleccionado: 'No seleccionado',
};

export async function registrarHistorialSeleccion(postulacionId: number, usuarioId: number | null, anterior: string | null, nuevo: string, observacion: string | null) {
  await ejecutar('INSERT INTO historial_seleccion (postulacion_id, usuario_id, estado_anterior, estado_nuevo, observacion) VALUES (?, ?, ?, ?, ?)', [postulacionId, usuarioId, anterior, nuevo, observacion?.slice(0, 500) ?? null]);
}

async function sincronizarHabilidades(postulanteId: number, nombres: string[]) {
  for (const nombre of nombres) {
    await ejecutar("INSERT IGNORE INTO habilidades (nombre, categoria) VALUES (?, 'tecnica')", [nombre]);
    const h = await consultarUno<{ id: number }>('SELECT id FROM habilidades WHERE nombre = ?', [nombre]);
    if (h) await ejecutar("INSERT IGNORE INTO postulante_habilidades (postulante_id, habilidad_id, origen) VALUES (?, ?, 'extraida')", [postulanteId, h.id]);
  }
}

/** Extrae texto (con OCR si es necesario) y datos estructurados del currículo mediante el motor de ML. */
export async function procesarCurriculo(curriculoId: number) {
  const cv = await consultarUno<any>('SELECT * FROM curriculos WHERE id = ?', [curriculoId]);
  if (!cv) throw noEncontrado('Currículo');
  try {
    const contenido = fs.readFileSync(rutaSegura('curriculos', cv.nombre_almacenado));
    const r = await ml.procesarArchivo(contenido, cv.nombre_original, cv.mime, 'curriculo');
    await ejecutar(
      "UPDATE curriculos SET texto_extraido = ?, usado_ocr = ?, datos_extraidos = ?, estado_procesamiento = 'procesado', error_procesamiento = ? WHERE id = ?",
      [r.texto, r.usado_ocr ? 1 : 0, JSON.stringify(r.datos_extraidos ?? {}), r.advertencia ?? null, curriculoId],
    );
    await sincronizarHabilidades(cv.postulante_id, (r.datos_extraidos?.habilidades ?? []) as string[]);
    return { estado: 'procesado' as const, usado_ocr: !!r.usado_ocr, advertencia: r.advertencia ?? null };
  } catch (error: any) {
    const mensaje = String(error?.message ?? 'Error desconocido').slice(0, 480);
    await ejecutar("UPDATE curriculos SET estado_procesamiento = 'error', error_procesamiento = ? WHERE id = ?", [mensaje, curriculoId]);
    return { estado: 'error' as const, usado_ocr: false, advertencia: mensaje };
  }
}

interface EntradaCurriculo {
  postulanteId: number;
  convocatoriaId: number;
  contenido: Buffer;
  nombreOriginal: string;
  usuarioId: number | null;
  esSintetico?: boolean;
  omitirValidacionFechas?: boolean;
}

export async function registrarCurriculo(e: EntradaCurriculo) {
  const conv = await consultarUno<any>('SELECT id, estado, fecha_inicio, fecha_cierre FROM convocatorias WHERE id = ?', [e.convocatoriaId]);
  if (!conv) throw noEncontrado('Convocatoria');
  if (!e.omitirValidacionFechas) {
    const hoy = aFechaSql(new Date());
    if (conv.estado !== 'publicada') throw conflicto('La convocatoria no está abierta para postulaciones');
    if (hoy > aFechaSql(new Date(conv.fecha_cierre))) throw conflicto('El plazo de postulación de esta convocatoria ya venció');
    if (hoy < aFechaSql(new Date(conv.fecha_inicio))) throw conflicto('La convocatoria aún no inicia');
  }
  const postulante = await consultarUno<any>('SELECT id, usuario_id FROM postulantes WHERE id = ?', [e.postulanteId]);
  if (!postulante) throw noEncontrado('Postulante');

  const { tipo, mime } = detectarTipoArchivo(e.contenido, ['pdf', 'docx']);
  const hash = sha256(e.contenido);

  const existente = await consultarUno<any>('SELECT id, estado FROM postulaciones WHERE postulante_id = ? AND convocatoria_id = ?', [e.postulanteId, e.convocatoriaId]);
  if (existente && existente.estado !== 'postulado') throw conflicto('Su postulación ya está en revisión; no es posible reemplazar el currículo');
  const repetidoPropio = await consultarUno('SELECT id FROM curriculos WHERE postulante_id = ? AND convocatoria_id = ? AND hash_sha256 = ?', [e.postulanteId, e.convocatoriaId, hash]);
  if (repetidoPropio) throw conflicto('Ya cargó este mismo archivo para esta convocatoria');
  const duplicados = await consultar<{ id: number; postulante_id: number }>('SELECT id, postulante_id FROM curriculos WHERE convocatoria_id = ? AND hash_sha256 = ? AND postulante_id <> ?', [e.convocatoriaId, hash, e.postulanteId]);

  const nombreAlmacenado = guardarArchivo('curriculos', e.contenido, tipo);
  const resultado = await transaccion(async (conexion) => {
    const r = await ejecutar(
      `INSERT INTO curriculos (postulante_id, convocatoria_id, nombre_original, nombre_almacenado, mime, tamano_bytes, hash_sha256, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [e.postulanteId, e.convocatoriaId, sanearNombreArchivo(e.nombreOriginal), nombreAlmacenado, mime, e.contenido.length, hash, e.esSintetico ? 1 : 0],
      conexion);
    let postulacionId = existente?.id as number | undefined;
    if (postulacionId) {
      await ejecutar('UPDATE postulaciones SET curriculo_id = ? WHERE id = ?', [r.insertId, postulacionId], conexion);
    } else {
      const p = await ejecutar('INSERT INTO postulaciones (postulante_id, convocatoria_id, curriculo_id, estado) VALUES (?, ?, ?, ?)', [e.postulanteId, e.convocatoriaId, r.insertId, 'postulado'], conexion);
      postulacionId = p.insertId;
      await ejecutar("INSERT INTO historial_seleccion (postulacion_id, usuario_id, estado_anterior, estado_nuevo, observacion) VALUES (?, ?, NULL, 'postulado', 'Postulación registrada con currículo')", [postulacionId, e.usuarioId], conexion);
    }
    return { curriculoId: r.insertId, postulacionId: postulacionId! };
  });

  const procesamiento = await procesarCurriculo(resultado.curriculoId);
  if (postulante.usuario_id && !e.esSintetico) {
    await notificar({ usuarioId: postulante.usuario_id, canal: 'portal' }, { evento: 'postulacion_registrada', titulo: 'Postulación registrada', mensaje: 'Recibimos su currículo correctamente. Le avisaremos cuando cambie el estado de su postulación.' });
  }
  return { ...resultado, procesamiento, duplicado_de: duplicados };
}

/** Evalúa la coincidencia de un currículo con los requisitos de su convocatoria. El resultado es de apoyo; no decide. */
export async function analizarPostulacion(postulacionId: number) {
  const p = await consultarUno<any>(
    `SELECT pl.id, pl.curriculo_id, pl.convocatoria_id, c.puesto, c.descripcion, c.formacion_requerida, c.anios_experiencia_minimos
       FROM postulaciones pl JOIN convocatorias c ON c.id = pl.convocatoria_id WHERE pl.id = ?`, [postulacionId]);
  if (!p) throw noEncontrado('Postulación');
  if (!p.curriculo_id) throw new ErrorHttp(400, 'La postulación no tiene currículo cargado');
  let cv = await consultarUno<any>('SELECT id, texto_extraido, estado_procesamiento FROM curriculos WHERE id = ?', [p.curriculo_id]);
  if (!cv?.texto_extraido || cv.estado_procesamiento !== 'procesado') {
    await procesarCurriculo(p.curriculo_id);
    cv = await consultarUno<any>('SELECT id, texto_extraido, estado_procesamiento FROM curriculos WHERE id = ?', [p.curriculo_id]);
    if (!cv?.texto_extraido) throw new ErrorHttp(422, 'No se pudo extraer texto del currículo. Verifique que el archivo no esté dañado o vacío');
  }
  const requisitos = await consultar('SELECT id, tipo, descripcion, obligatorio, peso FROM requisitos_convocatoria WHERE convocatoria_id = ?', [p.convocatoria_id]);
  const r = await ml.evaluarCurriculo({
    texto: cv.texto_extraido,
    convocatoria: {
      puesto: p.puesto,
      descripcion: p.descripcion ?? '',
      formacion_requerida: p.formacion_requerida ?? '',
      anios_experiencia_minimos: p.anios_experiencia_minimos,
      requisitos: requisitos.map((x: any) => ({ ...x, obligatorio: !!x.obligatorio })),
    },
  });
  await ejecutar(
    `INSERT INTO resultados_ml (curriculo_id, convocatoria_id, porcentaje_coincidencia, similitud_tfidf, formacion_encontrada, anios_experiencia_detectados,
                               habilidades_identificadas, requisitos_cumplidos, requisitos_pendientes, perfil_clasificado, justificacion, version_metodo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE porcentaje_coincidencia = VALUES(porcentaje_coincidencia), similitud_tfidf = VALUES(similitud_tfidf),
       formacion_encontrada = VALUES(formacion_encontrada), anios_experiencia_detectados = VALUES(anios_experiencia_detectados),
       habilidades_identificadas = VALUES(habilidades_identificadas), requisitos_cumplidos = VALUES(requisitos_cumplidos),
       requisitos_pendientes = VALUES(requisitos_pendientes), perfil_clasificado = VALUES(perfil_clasificado),
       justificacion = VALUES(justificacion), version_metodo = VALUES(version_metodo), creado_en = CURRENT_TIMESTAMP`,
    [p.curriculo_id, p.convocatoria_id, r.porcentaje_coincidencia, r.similitud_tfidf, r.formacion_encontrada ?? null, r.anios_experiencia_detectados ?? null,
      JSON.stringify(r.habilidades_identificadas ?? []), JSON.stringify(r.requisitos_cumplidos ?? []), JSON.stringify(r.requisitos_pendientes ?? []),
      r.perfil_clasificado ?? null, r.justificacion ?? null, r.version_metodo ?? 'tfidf-coseno-v1'],
  );
  return r;
}

export async function analizarConvocatoria(convocatoriaId: number) {
  const filas = await consultar<{ id: number }>('SELECT id FROM postulaciones WHERE convocatoria_id = ? AND curriculo_id IS NOT NULL', [convocatoriaId]);
  let analizados = 0;
  const errores: { postulacion_id: number; mensaje: string }[] = [];
  for (const f of filas) {
    try {
      await analizarPostulacion(f.id);
      analizados++;
    } catch (error: any) {
      errores.push({ postulacion_id: f.id, mensaje: error?.message ?? 'Error' });
      if (error?.estado === 503 || error?.estado === 504) break; // motor no disponible: no insistir
    }
  }
  return { total: filas.length, analizados, errores };
}

export function formatearResultado(r: any) {
  return {
    ...r,
    habilidades_identificadas: analizarJson(r.habilidades_identificadas, []),
    requisitos_cumplidos: analizarJson(r.requisitos_cumplidos, []),
    requisitos_pendientes: analizarJson(r.requisitos_pendientes, []),
  };
}
