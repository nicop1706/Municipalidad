import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { ErrorHttp } from '../utilidades/errores';
import { entorno } from '../configuracion/entorno';

export function rutaNoEncontrada(req: Request, _res: Response, next: NextFunction) {
  next(new ErrorHttp(404, `Ruta no encontrada: ${req.method} ${req.path}`));
}

/** Manejo centralizado de errores. Nunca expone trazas internas al cliente. */
export function manejarErrores(error: any, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: 'Los datos enviados no son válidos',
      detalles: error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
  }
  if (error instanceof ErrorHttp) {
    return res.status(error.estado).json({ error: error.message, detalles: error.detalles });
  }
  if (error instanceof multer.MulterError) {
    const mensaje =
      error.code === 'LIMIT_FILE_SIZE'
        ? `El archivo supera el tamaño máximo de ${entorno.almacenamiento.tamanoMaximoMb} MB`
        : 'Error al recibir el archivo';
    return res.status(400).json({ error: mensaje });
  }
  if (error?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'Ya existe un registro con esos datos únicos' });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la solicitud no es un JSON válido' });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La solicitud es demasiado grande' });
  }
  console.error('[error no controlado]', error);
  return res.status(500).json({ error: 'Ocurrió un error interno. Intente nuevamente más tarde' });
}

/** Envuelve controladores asíncronos para delegar los errores al middleware central. */
export const asincrono =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
