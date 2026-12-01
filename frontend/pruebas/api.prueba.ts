import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, almacenToken, api, consultaDe, mensajeDeError } from '../src/servicios/api';

afterEach(() => { vi.restoreAllMocks(); sessionStorage.clear(); });

describe('cliente de API', () => {
  it('arma la cadena de consulta omitiendo valores vacíos', () => {
    expect(consultaDe({ a: 1, b: '', c: undefined, d: null, e: 'x y' })).toBe('?a=1&e=x+y');
    expect(consultaDe({})).toBe('');
  });

  it('adjunta el token JWT y devuelve el JSON', async () => {
    almacenToken.guardar('token-prueba');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const r = await api.get<{ ok: boolean }>('/panel/resumen', { x: 1 });
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/panel/resumen?x=1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-prueba');
  });

  it('convierte errores de validación en mensajes en español con detalle por campo', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ error: 'Los datos enviados no son válidos', detalles: [{ campo: 'asunto', mensaje: 'El asunto debe tener al menos 5 caracteres' }] }), { status: 400, headers: { 'content-type': 'application/json' } }));
    await expect(api.post('/tramites', {})).rejects.toBeInstanceOf(ErrorDeApi);
    try { await api.post('/tramites', {}); } catch (e) { expect(mensajeDeError(e)).toContain('asunto: El asunto debe tener al menos 5 caracteres'); }
  });

  it('cierra la sesión local cuando el servidor responde 401 con token', async () => {
    almacenToken.guardar('vencido');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: 'Sesión inválida' }), { status: 401, headers: { 'content-type': 'application/json' } }));
    await expect(api.get('/panel/resumen')).rejects.toThrow('Sesión inválida');
    expect(almacenToken.leer()).toBeNull();
  });

  it('informa un error claro cuando no hay conexión', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fallo de red'));
    await expect(api.get('/salud')).rejects.toThrow(/No se pudo conectar/);
  });
});
