import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { entorno } from '../configuracion/entorno';
import { ErrorHttp } from './errores';

export type TipoArchivo = 'pdf' | 'png' | 'jpg' | 'docx';

const FIRMAS: { tipo: TipoArchivo; mime: string; prueba: (b: Buffer) => boolean }[] = [
  { tipo: 'pdf', mime: 'application/pdf', prueba: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { tipo: 'png', mime: 'image/png', prueba: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { tipo: 'jpg', mime: 'image/jpeg', prueba: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    tipo: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    prueba: (b) => b[0] === 0x50 && b[1] === 0x4b && b.includes(Buffer.from('word/')),
  },
];

/** Valida el contenido real del archivo (no confía en la extensión ni en el tipo MIME declarado). */
export function detectarTipoArchivo(contenido: Buffer, permitidos: TipoArchivo[]): { tipo: TipoArchivo; mime: string } {
  const encontrado = FIRMAS.find((f) => f.prueba(contenido));
  if (!encontrado || !permitidos.includes(encontrado.tipo)) {
    throw new ErrorHttp(
      400,
      `Tipo de archivo no permitido. Formatos aceptados: ${permitidos.map((p) => p.toUpperCase()).join(', ')}`,
    );
  }
  return { tipo: encontrado.tipo, mime: encontrado.mime };
}

export function sha256(contenido: Buffer): string {
  return crypto.createHash('sha256').update(contenido).digest('hex');
}

export function directorioAlmacen(subcarpeta: 'documentos' | 'curriculos'): string {
  const dir = path.join(entorno.almacenamiento.directorio, subcarpeta);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Guarda el archivo con un nombre aleatorio (evita path traversal y colisiones). */
export function guardarArchivo(subcarpeta: 'documentos' | 'curriculos', contenido: Buffer, tipo: TipoArchivo): string {
  const nombre = `${crypto.randomUUID()}.${tipo}`;
  fs.writeFileSync(path.join(directorioAlmacen(subcarpeta), nombre), contenido, { mode: 0o640 });
  return nombre;
}

export function rutaSegura(subcarpeta: 'documentos' | 'curriculos', nombreAlmacenado: string): string {
  const base = directorioAlmacen(subcarpeta);
  const completa = path.resolve(base, path.basename(nombreAlmacenado));
  if (!completa.startsWith(base)) throw new ErrorHttp(400, 'Ruta de archivo inválida');
  return completa;
}

/** Subida en memoria con límite de tamaño; la validación real se hace sobre el contenido. */
export const subidaEnMemoria = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: entorno.almacenamiento.tamanoMaximoMb * 1024 * 1024, files: 1 },
});

export function sanearNombreArchivo(nombre: string): string {
  return path.basename(nombre).replace(/[^\w.\- áéíóúñÁÉÍÓÚÑ()]/g, '_').slice(0, 200);
}
