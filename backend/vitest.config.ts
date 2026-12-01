import { defineConfig } from 'vitest/config';
import os from 'os';
import path from 'path';

export default defineConfig({
  test: {
    include: ['pruebas/**/*.prueba.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false, // todas las pruebas comparten la misma base de datos
    env: {
      NODE_ENV: 'test',
      RONDAS_HASH: '4',
      LIMITE_LOGIN_15MIN: '5000',
      LIMITE_SOLICITUDES_15MIN: '100000',
      DIRECTORIO_ALMACENAMIENTO: path.join(os.tmpdir(), 'municipal_ai_pruebas'),
      // La conexión a MySQL y ML_URL se toman del entorno (BD_SERVIDOR, BD_USUARIO, BD_CONTRASENA, ML_URL).
    },
  },
});
