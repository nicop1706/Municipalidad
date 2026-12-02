import fs from 'fs';
import path from 'path';
import { crearAplicacion } from './aplicacion';
import { cerrarPool, verificarConexion } from './configuracion/base_datos';
import { entorno } from './configuracion/entorno';
import { ejecutarMigraciones } from './utilidades/ejecutar_migraciones';
import { completarDemostracionML, sembrarDemostracion } from './utilidades/sembrar_demo';
import { ejecutarVigilancia } from './servicios/vigilancia.servicio';

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function esperarBaseDatos(intentos = 40) {
  for (let i = 1; i <= intentos; i++) {
    if (await verificarConexion()) return;
    console.log(`[inicio] esperando la base de datos (${i}/${intentos})...`);
    await esperar(3000);
  }
  throw new Error('No fue posible conectar con la base de datos');
}

async function iniciar() {
  fs.mkdirSync(path.join(entorno.almacenamiento.directorio, 'documentos'), { recursive: true });
  fs.mkdirSync(path.join(entorno.almacenamiento.directorio, 'curriculos'), { recursive: true });
  await esperarBaseDatos();
  await ejecutarMigraciones();
  if (entorno.demostracion.sembrar) await sembrarDemostracion();

  const app = crearAplicacion();
  const servidor = app.listen(entorno.puerto, () => console.log(`[inicio] API Municipalidad de Yau escuchando en el puerto ${entorno.puerto}`));

  // La parte de la demostración que depende del motor de ML se completa en segundo plano.
  if (entorno.demostracion.sembrar) completarDemostracionML().catch((e) => console.error('[demo] error en segundo plano', e));

  // Revisión periódica de trámites por vencer/retrasados y cierre automático de convocatorias vencidas.
  const revisar = async () => {
    try {
      const { consultar } = await import('./configuracion/base_datos');
      await consultar("UPDATE convocatorias SET estado = 'cerrada' WHERE estado = 'publicada' AND fecha_cierre < UTC_DATE()");
      const r = await ejecutarVigilancia();
      if (r.avisos_por_vencer + r.avisos_retrasados > 0) console.log('[vigilancia]', r);
    } catch (e) { console.error('[vigilancia] error', e); }
  };
  const temporizador = setInterval(revisar, 60 * 60 * 1000);
  setTimeout(revisar, 30_000);

  const apagar = async () => {
    console.log('[apagado] cerrando servidor...');
    clearInterval(temporizador);
    servidor.close(async () => { await cerrarPool(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', apagar);
  process.on('SIGINT', apagar);
}

iniciar().catch((error) => {
  console.error('[inicio] error fatal:', error);
  process.exit(1);
});
