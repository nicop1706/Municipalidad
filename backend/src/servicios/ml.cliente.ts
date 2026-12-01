import { entorno } from '../configuracion/entorno';
import { ErrorHttp } from '../utilidades/errores';

/** Cliente HTTP del motor de Machine Learning (FastAPI). */
async function solicitar<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), entorno.ml.tiempoEsperaMs);
  try {
    const cabeceras: Record<string, string> = { ...(opciones.headers as Record<string, string> | undefined) };
    if (entorno.ml.clave) cabeceras['x-clave-interna'] = entorno.ml.clave;
    const respuesta = await fetch(`${entorno.ml.url}${ruta}`, { ...opciones, headers: cabeceras, signal: controlador.signal });
    const cuerpo = await respuesta.text();
    let datos: any = null;
    try {
      datos = cuerpo ? JSON.parse(cuerpo) : null;
    } catch {
      datos = { detalle: cuerpo };
    }
    if (!respuesta.ok) {
      const detalle = typeof datos?.detail === 'string' ? datos.detail : typeof datos?.detalle === 'string' ? datos.detalle : 'respuesta inválida';
      throw new ErrorHttp(respuesta.status === 503 ? 503 : 502, `El motor de Machine Learning respondió con error: ${detalle}`);
    }
    return datos as T;
  } catch (error: any) {
    if (error instanceof ErrorHttp) throw error;
    if (error?.name === 'AbortError') throw new ErrorHttp(504, 'El motor de Machine Learning tardó demasiado en responder');
    throw new ErrorHttp(503, 'El motor de Machine Learning no está disponible en este momento');
  } finally {
    clearTimeout(temporizador);
  }
}

export const ml = {
  estado: () => solicitar<any>('/salud'),
  estadoModelos: () => solicitar<any>('/modelos'),
  entrenarTramites: (forzarSintetico = false) =>
    solicitar<any>(`/entrenar/tramites?forzar_sintetico=${forzarSintetico}`, { method: 'POST' }),
  predecirLote: (tramites: unknown[]) =>
    solicitar<{ predicciones: any[]; modelo: any }>('/predecir/lote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tramites }),
    }),
  procesarArchivo: (contenido: Buffer, nombre: string, mime: string, modo: 'documento' | 'curriculo') => {
    const formulario = new FormData();
    formulario.append('archivo', new Blob([new Uint8Array(contenido)], { type: mime }), nombre);
    return solicitar<any>(`/${modo === 'curriculo' ? 'curriculos' : 'documentos'}/procesar`, { method: 'POST', body: formulario });
  },
  evaluarCurriculo: (carga: unknown) =>
    solicitar<any>('/seleccion/evaluar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(carga),
    }),
  similitudCurriculos: (carga: unknown) =>
    solicitar<any>('/seleccion/similitud', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(carga),
    }),
  clasificarDocumento: (texto: string) =>
    solicitar<any>('/documentos/clasificar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texto }),
    }),
};
