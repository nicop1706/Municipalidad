import { z, ZodErrorMap, ZodIssueCode } from 'zod';

/** Mensajes de validación en español para toda la API. */
const mapaErrores: ZodErrorMap = (incidencia, contexto) => {
  switch (incidencia.code) {
    case ZodIssueCode.invalid_type:
      if (incidencia.received === 'undefined' || incidencia.received === 'null') return { message: 'Este campo es obligatorio' };
      return { message: `Tipo de dato inválido (se esperaba ${traducirTipo(incidencia.expected)})` };
    case ZodIssueCode.too_small:
      if (incidencia.type === 'string') return { message: `Debe tener al menos ${incidencia.minimum} caracteres` };
      if (incidencia.type === 'array') return { message: `Debe incluir al menos ${incidencia.minimum} elemento(s)` };
      return { message: `El valor mínimo permitido es ${incidencia.minimum}` };
    case ZodIssueCode.too_big:
      if (incidencia.type === 'string') return { message: `No puede superar ${incidencia.maximum} caracteres` };
      return { message: `El valor máximo permitido es ${incidencia.maximum}` };
    case ZodIssueCode.invalid_enum_value:
      return { message: `Valor no permitido. Opciones: ${incidencia.options.join(', ')}` };
    case ZodIssueCode.invalid_string:
      if (incidencia.validation === 'email') return { message: 'Correo electrónico inválido' };
      return { message: 'Formato inválido' };
    default:
      return { message: contexto.defaultError };
  }
};

function traducirTipo(tipo: string): string {
  const mapa: Record<string, string> = { string: 'texto', number: 'número', boolean: 'verdadero/falso', date: 'fecha', array: 'lista', object: 'objeto' };
  return mapa[tipo] ?? tipo;
}

z.setErrorMap(mapaErrores);

export const idEntero = z.coerce.number().int().positive();
export const textoCorto = (min = 1, max = 200) => z.string().trim().min(min).max(max);
export const textoOpcional = (max = 500) => z.string().trim().max(max).optional().nullable();
export const fechaISO = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Fecha inválida (use AAAA-MM-DD)');

export const contrasenaSegura = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(100)
  .regex(/[A-Za-z]/, 'La contraseña debe incluir al menos una letra')
  .regex(/[0-9]/, 'La contraseña debe incluir al menos un número');

export const tipoDocumentoIdentidad = z.enum(['DNI', 'CE', 'PASAPORTE', 'RUC']);

/** Valida el número de documento según su tipo. */
export function validarNumeroDocumento(tipo: string, numero: string): string | null {
  if (tipo === 'DNI') return /^\d{8}$/.test(numero) ? null : 'El DNI debe tener 8 dígitos';
  if (tipo === 'RUC') return /^(10|15|17|20)\d{9}$/.test(numero) ? null : 'El RUC debe tener 11 dígitos y un prefijo válido';
  if (tipo === 'CE') return /^[A-Za-z0-9]{9,12}$/.test(numero) ? null : 'El carnet de extranjería debe tener entre 9 y 12 caracteres';
  return /^[A-Za-z0-9]{6,15}$/.test(numero) ? null : 'El pasaporte debe tener entre 6 y 15 caracteres';
}

export const paginacion = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(200).default(20),
});

export function enmascararDocumento(numero: string): string {
  if (!numero || numero.length <= 3) return numero;
  return '*'.repeat(numero.length - 3) + numero.slice(-3);
}
