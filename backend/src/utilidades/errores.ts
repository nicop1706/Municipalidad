export class ErrorHttp extends Error {
  constructor(
    public estado: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorHttp';
  }
}

export const noEncontrado = (entidad: string) => new ErrorHttp(404, `${entidad} no encontrado`);
export const solicitudInvalida = (mensaje: string, detalles?: unknown) => new ErrorHttp(400, mensaje, detalles);
export const prohibido = (mensaje = 'No tiene permisos para realizar esta acción') => new ErrorHttp(403, mensaje);
export const conflicto = (mensaje: string) => new ErrorHttp(409, mensaje);
