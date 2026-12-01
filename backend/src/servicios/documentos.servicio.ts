import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { detectarTipoArchivo, guardarArchivo, sanearNombreArchivo, sha256 } from '../utilidades/archivos';
import { ErrorHttp, conflicto, noEncontrado } from '../utilidades/errores';
import { ml } from './ml.cliente';
import { registrarHistorial } from './tramites.servicio';
import { notificarTramite } from './notificaciones.servicio';

export const TIPOS_DOCUMENTO = [
  'sin_clasificar', 'solicitud', 'identidad', 'recibo_pago', 'plano', 'contrato', 'constancia', 'informe', 'carta', 'otro',
] as const;

interface EntradaSubida {
  tramiteId: number | null;
  contenido: Buffer;
  nombreOriginal: string;
  tipoDocumento?: string;
  documentoOrigenId?: number | null;
  subidoPor: number | null;
  visibleCiudadano?: boolean;
  esSintetico?: boolean;
  omitirML?: boolean;
}

export async function subirDocumento(e: EntradaSubida) {
  const { tipo, mime } = detectarTipoArchivo(e.contenido, ['pdf', 'png', 'jpg']);
  const hash = sha256(e.contenido);

  if (e.tramiteId) {
    const repetido = await consultarUno<{ id: number }>('SELECT id FROM documentos WHERE tramite_id = ? AND hash_sha256 = ?', [e.tramiteId, hash]);
    if (repetido) throw conflicto(`Este archivo ya fue adjuntado a este trámite (documento #${repetido.id}). Si es una corrección, suba una versión distinta`);
  }
  const similares = await consultar<{ id: number; tramite_id: number | null }>('SELECT id, tramite_id FROM documentos WHERE hash_sha256 = ? LIMIT 5', [hash]);

  let version = 1;
  let origenRaiz: number | null = null;
  if (e.documentoOrigenId) {
    const origen = await consultarUno<any>('SELECT id, documento_origen_id, tramite_id FROM documentos WHERE id = ?', [e.documentoOrigenId]);
    if (!origen) throw noEncontrado('Documento de origen');
    if (e.tramiteId && origen.tramite_id !== e.tramiteId) throw new ErrorHttp(400, 'El documento de origen pertenece a otro trámite');
    origenRaiz = origen.documento_origen_id ?? origen.id;
    const max = await consultarUno<{ v: number }>('SELECT MAX(version) AS v FROM documentos WHERE id = ? OR documento_origen_id = ?', [origenRaiz, origenRaiz]);
    version = Number(max?.v ?? 1) + 1;
  }

  let texto: string | null = null;
  let usadoOcr = false;
  let clasificacion: string | null = null;
  let avisoProcesamiento: string | null = null;
  if (!e.omitirML) {
    try {
      const r = await ml.procesarArchivo(e.contenido, sanearNombreArchivo(e.nombreOriginal), mime, 'documento');
      texto = r.texto ?? null;
      usadoOcr = !!r.usado_ocr;
      clasificacion = r.clasificacion?.tipo ?? null;
      if (r.advertencia) avisoProcesamiento = r.advertencia;
    } catch (error: any) {
      avisoProcesamiento = `No se pudo extraer el texto automáticamente: ${error?.message ?? 'motor no disponible'}`;
    }
  }

  const nombreAlmacenado = guardarArchivo('documentos', e.contenido, tipo);
  const tipoFinal = e.tipoDocumento && e.tipoDocumento !== 'sin_clasificar' ? e.tipoDocumento : clasificacion ?? 'sin_clasificar';
  const r = await ejecutar(
    `INSERT INTO documentos (tramite_id, tipo_documento, clasificacion_automatica, nombre_original, nombre_almacenado, mime, tamano_bytes,
                            hash_sha256, version, documento_origen_id, texto_extraido, usado_ocr, visible_ciudadano, subido_por, es_sintetico)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [e.tramiteId, tipoFinal, clasificacion, sanearNombreArchivo(e.nombreOriginal), nombreAlmacenado, mime, e.contenido.length, hash, version, origenRaiz, texto, usadoOcr ? 1 : 0, e.visibleCiudadano === false ? 0 : 1, e.subidoPor, e.esSintetico ? 1 : 0],
  );
  if (e.tramiteId) {
    await registrarHistorial(undefined, e.tramiteId, e.subidoPor, 'documento_adjuntado', `Documento adjuntado: ${sanearNombreArchivo(e.nombreOriginal)} (v${version})`);
    const t = await consultarUno<{ codigo: string }>('SELECT codigo FROM tramites WHERE id = ?', [e.tramiteId]);
    await notificarTramite(e.tramiteId, { evento: 'documento_recibido', titulo: `${t?.codigo}: documento recibido`, mensaje: `Se recibió el documento "${sanearNombreArchivo(e.nombreOriginal)}" en su trámite ${t?.codigo}.` });
  }
  return {
    id: r.insertId,
    version,
    tipo_documento: tipoFinal,
    clasificacion_automatica: clasificacion,
    usado_ocr: usadoOcr,
    texto_extraido: texto ? texto.length : 0,
    duplicado_de: similares.map((s) => ({ documento_id: s.id, tramite_id: s.tramite_id })),
    advertencia: avisoProcesamiento,
  };
}
