import request from 'supertest';
import { Express } from 'express';
import { crearAplicacion } from '../src/aplicacion';
import { ejecutarMigraciones } from '../src/utilidades/ejecutar_migraciones';
import { sembrarDemostracion } from '../src/utilidades/sembrar_demo';
import { cerrarPool } from '../src/configuracion/base_datos';
import { entorno } from '../src/configuracion/entorno';

export const CONTRASENA_DEMO = entorno.demostracion.contrasenaDemo;
let app: Express | null = null;

export async function prepararEntorno(): Promise<Express> {
  if (!app) {
    await ejecutarMigraciones();
    await sembrarDemostracion();
    app = crearAplicacion();
  }
  return app;
}

export async function finalizarEntorno() {
  await cerrarPool();
}

export async function iniciarSesion(a: Express, correo: string, contrasena = CONTRASENA_DEMO): Promise<string> {
  const r = await request(a).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena });
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión con ${correo}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token as string;
}

export const con = (token: string) => ({ Authorization: `Bearer ${token}` });

let contadorDocumento = Math.floor(60_000_000 + Math.random() * 9_000_000);
/** DNI único para pruebas (rango distinto al de la siembra de demostración). */
export const dniNuevo = () => String(contadorDocumento++);
export const correoNuevo = (prefijo = 'prueba') => `${prefijo}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@prueba.local`;

/** PDF mínimo válido (firma %PDF-) con contenido único para evitar choques de hash. */
export function pdfMinimo(texto = 'prueba'): Buffer {
  const cuerpo = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n% ${texto} ${Math.random()}\ntrailer<</Root 1 0 R>>\n%%EOF`;
  return Buffer.from(cuerpo, 'latin1');
}

export async function motorMLDisponible(): Promise<boolean> {
  try {
    const r = await fetch(`${entorno.ml.url}/salud`, { signal: AbortSignal.timeout(3000) });
    const d: any = await r.json();
    return r.ok && d.modelos_entrenados === true;
  } catch {
    return false;
  }
}
