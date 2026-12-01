import fs from 'fs';
import path from 'path';
import { cerrarPool, consultar, ejecutar, obtenerPool } from '../configuracion/base_datos';

/** Directorio con los .sql. En Docker se monta en /app/base_datos; en local está junto al backend. */
export function directorioBaseDatos(): string {
  const candidatos = [process.env.DIRECTORIO_BASE_DATOS, path.resolve(__dirname, '../../../base_datos'), path.resolve(__dirname, '../../base_datos'), '/app/base_datos'];
  const encontrado = candidatos.find((c) => c && fs.existsSync(path.join(c, 'esquema.sql')));
  if (!encontrado) throw new Error('No se encontró el directorio base_datos con esquema.sql');
  return encontrado;
}

/** Separa un script SQL en sentencias (el esquema no usa delimitadores ni procedimientos). */
function sentencias(sql: string): string[] {
  const sinComentarios = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  return sinComentarios.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
}

async function ejecutarScript(archivo: string) {
  const conexion = await obtenerPool().getConnection();
  try {
    for (const s of sentencias(fs.readFileSync(archivo, 'utf8'))) await conexion.query(s);
  } finally {
    conexion.release();
  }
}

/** Aplica las migraciones pendientes (cada una una sola vez) y los datos iniciales de catálogo (idempotentes). */
export async function ejecutarMigraciones(): Promise<string[]> {
  const base = directorioBaseDatos();
  await ejecutarScript(path.join(base, 'esquema.sql')); // idempotente: crea la tabla de control si no existe
  const aplicadas = new Set((await consultar<{ nombre: string }>('SELECT nombre FROM migraciones_aplicadas')).map((f) => f.nombre));
  const nuevas: string[] = [];
  const dirMigraciones = path.join(base, 'migraciones');
  const archivos = fs.existsSync(dirMigraciones) ? fs.readdirSync(dirMigraciones).filter((f) => f.endsWith('.sql')).sort() : [];
  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) continue;
    try {
      await ejecutarScript(path.join(dirMigraciones, archivo));
    } catch (error: any) {
      // Un índice que ya existe (por ejemplo, creado por un esquema anterior) no debe impedir registrar la migración.
      if (!['ER_DUP_KEYNAME', 'ER_TABLE_EXISTS_ERROR', 'ER_DUP_FIELDNAME'].includes(error?.code)) throw error;
    }
    await ejecutar('INSERT INTO migraciones_aplicadas (nombre) VALUES (?)', [archivo]);
    nuevas.push(archivo);
  }
  await ejecutarScript(path.join(base, 'datos_iniciales.sql'));
  console.log(nuevas.length ? `[migraciones] aplicadas: ${nuevas.join(', ')}` : '[migraciones] la base de datos está al día');
  return nuevas;
}

if (require.main === module) {
  ejecutarMigraciones()
    .then(() => cerrarPool())
    .catch((e) => { console.error('[migraciones] error:', e); process.exit(1); });
}
