import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { entorno } from '../configuracion/entorno';

/**
 * Copia de seguridad lógica de la base de datos (mysqldump) en almacenamiento/respaldos.
 * Uso: npm run respaldo. Requiere el cliente mysqldump (incluido en la imagen Docker del backend).
 */
export function respaldarBaseDatos(): Promise<string> {
  const directorio = path.join(entorno.almacenamiento.directorio, 'respaldos');
  fs.mkdirSync(directorio, { recursive: true });
  const archivo = path.join(directorio, `respaldo-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);
  return new Promise((resolver, rechazar) => {
    const salida = fs.createWriteStream(archivo, { mode: 0o600 });
    const proceso = spawn('mysqldump', [
      `--host=${entorno.baseDatos.servidor}`, `--port=${entorno.baseDatos.puerto}`, `--user=${entorno.baseDatos.usuario}`,
      '--single-transaction', '--routines', '--default-character-set=utf8mb4', entorno.baseDatos.nombre,
    ], { env: { ...process.env, MYSQL_PWD: entorno.baseDatos.contrasena } });
    let error = '';
    proceso.stdout.pipe(salida);
    proceso.stderr.on('data', (d) => (error += d.toString()));
    proceso.on('error', (e) => rechazar(new Error(`No se pudo ejecutar mysqldump: ${e.message}`)));
    proceso.on('close', (codigo) => (codigo === 0 ? resolver(archivo) : rechazar(new Error(`mysqldump terminó con código ${codigo}: ${error}`))));
  });
}

if (require.main === module) {
  respaldarBaseDatos()
    .then((a) => console.log(`Respaldo creado: ${a}`))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
