/** MySQL devuelve columnas JSON ya analizadas; MariaDB las devuelve como texto. Esta función admite ambos casos. */
export function analizarJson<T = any>(valor: unknown, porDefecto: T | null = null): T | null {
  if (valor === null || valor === undefined) return porDefecto;
  if (typeof valor === 'string') {
    try {
      return JSON.parse(valor) as T;
    } catch {
      return porDefecto;
    }
  }
  return valor as T;
}
