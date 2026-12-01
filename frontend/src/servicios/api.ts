/** Cliente HTTP de la API. Adjunta el token JWT y normaliza los errores en español. */
const CLAVE_TOKEN = 'municipal_ai_token';

export class ErrorDeApi extends Error {
  constructor(public estado: number, mensaje: string, public detalles: { campo: string; mensaje: string }[] = []) {
    super(mensaje);
  }
}

export const almacenToken = {
  leer(): string | null { try { return sessionStorage.getItem(CLAVE_TOKEN); } catch { return null; } },
  guardar(t: string) { try { sessionStorage.setItem(CLAVE_TOKEN, t); } catch { /* sin almacenamiento disponible */ } },
  borrar() { try { sessionStorage.removeItem(CLAVE_TOKEN); } catch { /* sin almacenamiento disponible */ } },
};

let alExpirarSesion: (() => void) | null = null;
export function registrarExpiracion(fn: () => void) { alExpirarSesion = fn; }

type Parametros = Record<string, string | number | boolean | undefined | null>;
export function consultaDe(p?: Parametros): string {
  if (!p) return '';
  const u = new URLSearchParams();
  Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') u.set(k, String(v)); });
  const s = u.toString();
  return s ? `?${s}` : '';
}

async function solicitar<T>(metodo: string, ruta: string, cuerpo?: unknown, esFormulario = false): Promise<T> {
  const cabeceras: Record<string, string> = {};
  const token = almacenToken.leer();
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined && !esFormulario) cabeceras['Content-Type'] = 'application/json';
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : esFormulario ? (cuerpo as FormData) : JSON.stringify(cuerpo) });
  } catch {
    throw new ErrorDeApi(0, 'No se pudo conectar con el servidor. Verifique su conexión e inténtelo nuevamente.');
  }
  if (respuesta.status === 204) return undefined as T;
  const tipo = respuesta.headers.get('content-type') ?? '';
  const datos = tipo.includes('application/json') ? await respuesta.json().catch(() => null) : null;
  if (!respuesta.ok) {
    if (respuesta.status === 401 && token && !ruta.startsWith('/autenticacion/iniciar-sesion')) { almacenToken.borrar(); alExpirarSesion?.(); }
    throw new ErrorDeApi(respuesta.status, datos?.error ?? `Error ${respuesta.status} del servidor`, datos?.detalles ?? []);
  }
  return datos as T;
}

export const api = {
  get: <T>(ruta: string, p?: Parametros) => solicitar<T>('GET', ruta + consultaDe(p)),
  post: <T>(ruta: string, cuerpo?: unknown) => solicitar<T>('POST', ruta, cuerpo ?? {}),
  put: <T>(ruta: string, cuerpo?: unknown) => solicitar<T>('PUT', ruta, cuerpo ?? {}),
  subir: <T>(ruta: string, formulario: FormData) => solicitar<T>('POST', ruta, formulario, true),
  /** Descarga un archivo autenticado (PDF, XLSX, documentos) y lo entrega al navegador. */
  async descargar(ruta: string, nombreSugerido: string, p?: Parametros) {
    const token = almacenToken.leer();
    const r = await fetch(`/api${ruta}${consultaDe(p)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) {
      const d = await r.json().catch(() => null);
      throw new ErrorDeApi(r.status, d?.error ?? 'No se pudo descargar el archivo');
    }
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombreSugerido; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  /** Abre un archivo autenticado en una pestaña nueva (vista previa). */
  async abrir(ruta: string) {
    const token = almacenToken.leer();
    const r = await fetch(`/api${ruta}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) { const d = await r.json().catch(() => null); throw new ErrorDeApi(r.status, d?.error ?? 'No se pudo abrir el archivo'); }
    const url = URL.createObjectURL(await r.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

export function mensajeDeError(e: unknown): string {
  if (e instanceof ErrorDeApi) {
    const extra = e.detalles.length ? ' — ' + e.detalles.map((d) => `${d.campo}: ${d.mensaje}`).join('; ') : '';
    return e.message + extra;
  }
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado';
}
