import mysql, { Pool, PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { entorno } from './entorno';

let pool: Pool | null = null;

export function obtenerPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: entorno.baseDatos.servidor,
      port: entorno.baseDatos.puerto,
      database: entorno.baseDatos.nombre,
      user: entorno.baseDatos.usuario,
      password: entorno.baseDatos.contrasena,
      waitForConnections: true,
      connectionLimit: entorno.baseDatos.limiteConexiones,
      charset: 'utf8mb4',
      dateStrings: false,
      timezone: 'Z',
      decimalNumbers: true,
      multipleStatements: false,
    });
    // Todas las fechas se almacenan y comparan en UTC, sin depender de la zona horaria del servidor MySQL.
    (pool as any).pool.on('connection', (conexion: any) => conexion.query("SET time_zone = '+00:00'"));
  }
  return pool;
}

export type Ejecutor = Pick<Pool | PoolConnection, 'query'>;

/** Ejecuta una consulta parametrizada (protección contra inyección SQL) y devuelve las filas. */
export async function consultar<T = Record<string, any>>(
  sql: string,
  parametros: unknown[] = [],
  ejecutor: Ejecutor = obtenerPool(),
): Promise<T[]> {
  const [filas] = await ejecutor.query(sql, parametros);
  return filas as T[];
}

export async function consultarUno<T = Record<string, any>>(
  sql: string,
  parametros: unknown[] = [],
  ejecutor: Ejecutor = obtenerPool(),
): Promise<T | null> {
  const filas = await consultar<T>(sql, parametros, ejecutor);
  return filas.length ? filas[0] : null;
}

/** Ejecuta INSERT/UPDATE/DELETE y devuelve el resultado (insertId, affectedRows). */
export async function ejecutar(
  sql: string,
  parametros: unknown[] = [],
  ejecutor: Ejecutor = obtenerPool(),
): Promise<ResultSetHeader> {
  const [resultado] = await ejecutor.query(sql, parametros);
  return resultado as ResultSetHeader;
}

export async function transaccion<T>(trabajo: (conexion: PoolConnection) => Promise<T>): Promise<T> {
  const conexion = await obtenerPool().getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await trabajo(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

export async function verificarConexion(): Promise<boolean> {
  try {
    await obtenerPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function cerrarPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
