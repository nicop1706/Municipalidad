import { describe, expect, it } from 'vitest';
import { claseEstado, etiqueta, ETIQUETAS_ESTADO, fechaCorta, humanizar, numero, porcentaje, tamano, tiene } from '../src/utilidades/formato';

describe('utilidades de formato', () => {
  it('etiqueta estados en español y tolera valores desconocidos', () => {
    expect(etiqueta(ETIQUETAS_ESTADO, 'pendiente_subsanacion')).toBe('Pendiente de subsanación');
    expect(etiqueta(ETIQUETAS_ESTADO, 'otro_estado')).toBe('otro estado');
    expect(etiqueta(ETIQUETAS_ESTADO, null)).toBe('—');
  });
  it('formatea fechas en UTC sin desfase de día', () => { expect(fechaCorta('2026-03-05T00:00:00.000Z')).toBe('05/03/2026'); expect(fechaCorta(null)).toBe('—'); expect(fechaCorta('no-es-fecha')).toBe('—'); });
  it('formatea números, porcentajes y tamaños', () => {
    expect(porcentaje(0.256)).toBe('26%'); expect(porcentaje(null)).toBe('—'); expect(numero(null)).toBe('—');
    expect(tamano(500)).toBe('500 B'); expect(tamano(2048)).toBe('2.0 KB'); expect(tamano(5 * 1024 * 1024)).toBe('5.0 MB');
  });
  it('humaniza identificadores', () => { expect(humanizar('recibo_pago')).toBe('Recibo pago'); });
  it('comprueba permisos', () => { expect(tiene(['a', 'b'], 'a')).toBe(true); expect(tiene(['a'], 'a', 'b')).toBe(false); expect(tiene(undefined, 'a')).toBe(false); });
  it('asigna color distinto a estados críticos', () => { expect(claseEstado('rechazado')).toContain('red'); expect(claseEstado('finalizado')).toContain('emerald'); });
});
