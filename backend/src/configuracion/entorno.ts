import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

function texto(nombre: string, porDefecto?: string): string {
  const valor = process.env[nombre] ?? porDefecto;
  if (valor === undefined || valor === '') {
    throw new Error(`Falta la variable de entorno obligatoria: ${nombre}`);
  }
  return valor;
}

function entero(nombre: string, porDefecto: number): number {
  const bruto = process.env[nombre];
  if (bruto === undefined || bruto === '') return porDefecto;
  const n = Number(bruto);
  if (!Number.isFinite(n)) throw new Error(`La variable ${nombre} debe ser numérica`);
  return n;
}

const esProduccion = process.env.NODE_ENV === 'production';

const secretoJwt = process.env.JWT_SECRETO ?? (esProduccion ? '' : 'secreto-solo-para-desarrollo-local-no-usar');
if (esProduccion && (secretoJwt.length < 32 || secretoJwt.startsWith('cambiar'))) {
  throw new Error('JWT_SECRETO debe definirse con al menos 32 caracteres en producción');
}

export const entorno = {
  esProduccion,
  puerto: entero('PUERTO_BACKEND', 4000),
  baseDatos: {
    servidor: texto('BD_SERVIDOR', 'localhost'),
    puerto: entero('BD_PUERTO', 3306),
    nombre: texto('BD_NOMBRE', 'municipal_ai'),
    usuario: texto('BD_USUARIO', 'muni'),
    contrasena: process.env.BD_CONTRASENA ?? '',
    limiteConexiones: entero('BD_LIMITE_CONEXIONES', 10),
  },
  jwt: {
    secreto: secretoJwt,
    expiracion: process.env.JWT_EXPIRACION ?? '8h',
  },
  seguridad: {
    intentosMaximos: entero('LOGIN_INTENTOS_MAXIMOS', 5),
    minutosBloqueo: entero('LOGIN_MINUTOS_BLOQUEO', 15),
    rondasHash: entero('RONDAS_HASH', 10),
    limiteGeneral: entero('LIMITE_SOLICITUDES_15MIN', 600),
    limiteLogin: entero('LIMITE_LOGIN_15MIN', 30),
  },
  almacenamiento: {
    directorio: path.resolve(process.env.DIRECTORIO_ALMACENAMIENTO ?? path.join(process.cwd(), '..', 'almacenamiento')),
    tamanoMaximoMb: entero('TAMANO_MAXIMO_ARCHIVO_MB', 10),
  },
  ml: {
    url: process.env.ML_URL ?? 'http://localhost:8000',
    tiempoEsperaMs: entero('ML_TIEMPO_ESPERA_MS', 60000),
    clave: process.env.ML_CLAVE_INTERNA ?? '',
  },
  correo: {
    servidor: process.env.SMTP_SERVIDOR ?? '',
    puerto: entero('SMTP_PUERTO', 587),
    usuario: process.env.SMTP_USUARIO ?? '',
    contrasena: process.env.SMTP_CONTRASENA ?? '',
    remitente: process.env.SMTP_REMITENTE ?? 'no-responder@municipal-ai.local',
  },
  frontend: {
    origenesPermitidos: (process.env.ORIGENES_PERMITIDOS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    urlPublica: process.env.URL_PUBLICA_FRONTEND ?? 'http://localhost:8080',
  },
  demostracion: {
    sembrar: (process.env.SEMBRAR_DEMO ?? 'false').toLowerCase() === 'true',
    contrasenaDemo: process.env.CONTRASENA_DEMO ?? 'Demo2026!',
  },
};
