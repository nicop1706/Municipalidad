import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar } from '../configuracion/base_datos';
import { idEntero } from '../validaciones/comunes';
import { ml } from '../servicios/ml.cliente';
import { ejecutarPredicciones, filtroAlcance, verificarAccesoTramite } from '../servicios/tramites.servicio';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { analizarJson } from '../utilidades/json';
import { ErrorHttp } from '../utilidades/errores';

/** Registra en la base de datos los modelos entrenados por el motor de ML y activa la versión nueva. */
export async function registrarModelosEntrenados(respuesta: any) {
  for (const m of respuesta.modelos ?? []) {
    await ejecutar('UPDATE modelos_ml SET activo = 0 WHERE nombre = ?', [m.nombre]);
    await ejecutar(
      `INSERT INTO modelos_ml (nombre, version, algoritmo, origen_datos, filas_entrenamiento, metricas, activo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [m.nombre, m.version, m.algoritmo, respuesta.origen_datos, respuesta.filas ?? 0, JSON.stringify(m.metricas ?? {})],
    );
  }
}

export async function entrenar(req: Request, res: Response) {
  const { forzar_sintetico } = z.object({ forzar_sintetico: z.boolean().optional() }).parse(req.body ?? {});
  const respuesta = await ml.entrenarTramites(forzar_sintetico ?? false);
  await registrarModelosEntrenados(respuesta);
  await registrarAuditoria({ req, accion: 'entrenar_modelos', entidad: 'modelos_ml', cambios: { origen_datos: respuesta.origen_datos, filas: respuesta.filas } });
  res.json(respuesta);
}

export async function ejecutar_(req: Request, res: Response) {
  const { tramite_ids, todos_abiertos } = z.object({
    tramite_ids: z.array(idEntero).max(500).optional(),
    todos_abiertos: z.boolean().optional(),
  }).parse(req.body ?? {});
  let ids = tramite_ids ?? [];
  if (todos_abiertos) {
    const alcance = filtroAlcance(req.usuario!);
    const filas = await consultar<{ id: number }>(`SELECT t.id FROM tramites t WHERE t.estado <> 'finalizado' AND t.anulado = 0 ${alcance.sql} LIMIT 500`, alcance.parametros);
    ids = filas.map((f) => f.id);
  } else {
    for (const id of ids) await verificarAccesoTramite(req.usuario!, id);
  }
  if (!ids.length) throw new ErrorHttp(400, 'No hay trámites para procesar');
  const resultado = await ejecutarPredicciones(ids);
  await registrarAuditoria({ req, accion: 'ejecutar_predicciones', entidad: 'predicciones_ml', cambios: { procesados: resultado.procesados } });
  res.json(resultado);
}

export async function modelos(_req: Request, res: Response) {
  const registrados = await consultar<any>('SELECT * FROM modelos_ml ORDER BY entrenado_en DESC, id DESC LIMIT 30');
  let motor: any = null;
  let errorMotor: string | null = null;
  try {
    motor = await ml.estadoModelos();
  } catch (error: any) {
    errorMotor = error?.message ?? 'No disponible';
  }
  res.json({
    registrados: registrados.map((m) => ({ ...m, metricas: analizarJson(m.metricas, {}) })),
    motor,
    error_motor: errorMotor,
  });
}

export async function resumen(req: Request, res: Response) {
  const alcance = filtroAlcance(req.usuario!);
  const base = `FROM tramites t LEFT JOIN predicciones_ml p ON p.id = (SELECT MAX(x.id) FROM predicciones_ml x WHERE x.tramite_id = t.id)
                WHERE t.estado <> 'finalizado' AND t.anulado = 0 ${alcance.sql}`;
  const umbral = Number((await consultarUno<{ valor: string }>("SELECT valor FROM configuracion WHERE clave = 'ml.umbral_riesgo_retraso'"))?.valor ?? 0.6);
  const fila = await consultarUno<any>(
    `SELECT COUNT(*) AS abiertos, SUM(p.id IS NOT NULL) AS con_prediccion, SUM(p.riesgo_retraso >= ?) AS en_riesgo,
            SUM(p.es_anomalia = 1) AS anomalias, AVG(p.dias_estimados) AS promedio_dias_estimados ${base}`,
    [umbral, ...alcance.parametros],
  );
  res.json({ umbral_riesgo: umbral, ...fila, abiertos: Number(fila.abiertos), con_prediccion: Number(fila.con_prediccion ?? 0), en_riesgo: Number(fila.en_riesgo ?? 0), anomalias: Number(fila.anomalias ?? 0) });
}

export async function anomalias(req: Request, res: Response) {
  const alcance = filtroAlcance(req.usuario!);
  const filas = await consultar<any>(
    `SELECT t.id, t.codigo, t.asunto, t.estado, ct.nombre AS categoria, a.nombre AS area, p.motivos_anomalia, p.creado_en
       FROM tramites t
       JOIN categorias_tramites ct ON ct.id = t.categoria_id JOIN areas a ON a.id = t.area_id
       JOIN predicciones_ml p ON p.id = (SELECT MAX(x.id) FROM predicciones_ml x WHERE x.tramite_id = t.id)
      WHERE p.es_anomalia = 1 AND t.anulado = 0 ${alcance.sql} ORDER BY p.creado_en DESC LIMIT 200`,
    alcance.parametros,
  );
  res.json(filas.map((f) => ({ ...f, motivos_anomalia: analizarJson(f.motivos_anomalia, []) })));
}

export async function historialTramite(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  await verificarAccesoTramite(req.usuario!, id);
  const filas = await consultar<any>('SELECT * FROM predicciones_ml WHERE tramite_id = ? ORDER BY id DESC LIMIT 20', [id]);
  res.json(filas.map((f) => ({ ...f, motivos_anomalia: analizarJson(f.motivos_anomalia, []), explicacion: analizarJson(f.explicacion, {}) })));
}
