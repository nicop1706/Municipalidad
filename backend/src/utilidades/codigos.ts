import crypto from 'crypto';

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin caracteres ambiguos (I, O, 0, 1)

/** Código público de seguimiento de 12 caracteres, criptográficamente aleatorio. */
export function generarCodigoSeguimiento(): string {
  const bytes = crypto.randomBytes(12);
  let codigo = '';
  for (let i = 0; i < 12; i++) codigo += ALFABETO[bytes[i] % ALFABETO.length];
  return codigo;
}

export function formatearCodigoTramite(id: number, fecha: Date = new Date()): string {
  return `TR-${fecha.getUTCFullYear()}-${String(id).padStart(6, '0')}`;
}

export function formatearCodigoConvocatoria(id: number, fecha: Date = new Date()): string {
  return `CONV-${fecha.getUTCFullYear()}-${String(id).padStart(3, '0')}`;
}

export function aFechaSql(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function sumarDias(fecha: Date, dias: number): Date {
  const copia = new Date(fecha.getTime());
  copia.setUTCDate(copia.getUTCDate() + dias);
  return copia;
}

export function diasEntre(desde: Date, hasta: Date): number {
  return (hasta.getTime() - desde.getTime()) / 86_400_000;
}
