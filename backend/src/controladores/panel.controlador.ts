import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno } from '../configuracion/base_datos';
import { filtroAlcance } from '../servicios/tramites.servicio';

const num = (v: unknown) => Number(v ?? 0);

/** Indicadores y datos de gráficos del panel principal. Todo proviene de consultas a MySQL. */
export async function resumen(req: Request, res: Response) {
  const usuario = req.usuario!;
  const respuesta: Record<string, unknown> = {};

  if (usuario.permisos.includes('tramites.ver')) {
    const a = filtroAlcance(usuario);
    const p = a.parametros;
    const base = `FROM tramites t WHERE t.anulado = 0 ${a.sql}`;
    const k = await consultarUno<any>(
      `SELECT COUNT(*) AS total,
              SUM(t.estado IN ('registrado','pendiente_revision')) AS pendientes,
              SUM(t.estado IN ('en_evaluacion','observado','pendiente_subsanacion','aprobado','rechazado')) AS en_proceso,
              SUM(t.estado = 'finalizado') AS finalizados,
              SUM(t.prioridad = 'critica' AND t.estado <> 'finalizado') AS criticos,
              SUM(t.estado <> 'finalizado' AND t.fecha_limite < UTC_DATE()) AS retrasados,
              AVG(CASE WHEN t.estado = 'finalizado' THEN DATEDIFF(t.fecha_finalizacion, t.fecha_registro) END) AS promedio_atencion ${base}`, p);
    const ciudadanos = await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM ciudadanos');
    const porMes = await consultar<any>(`SELECT DATE_FORMAT(t.fecha_registro, '%Y-%m') AS mes, COUNT(*) AS total ${base} AND t.fecha_registro >= DATE_SUB(DATE_FORMAT(UTC_DATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY mes ORDER BY mes`, p);
    const porEstado = await consultar<any>(`SELECT t.estado, COUNT(*) AS total ${base} GROUP BY t.estado`, p);
    const porArea = await consultar<any>(`SELECT ar.sigla, ar.nombre, COUNT(*) AS total FROM tramites t JOIN areas ar ON ar.id = t.area_id WHERE t.anulado = 0 ${a.sql} GROUP BY ar.id ORDER BY total DESC`, p);
    const tiempo = await consultar<any>(`SELECT DATE_FORMAT(t.fecha_finalizacion, '%Y-%m') AS mes, ROUND(AVG(DATEDIFF(t.fecha_finalizacion, t.fecha_registro)), 1) AS dias ${base} AND t.estado = 'finalizado' AND t.fecha_finalizacion >= DATE_SUB(DATE_FORMAT(UTC_DATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY mes ORDER BY mes`, p);
    const prioridades = await consultar<any>(`SELECT t.prioridad, COUNT(*) AS total ${base} AND t.estado <> 'finalizado' GROUP BY t.prioridad`, p);
    respuesta.tramites = {
      indicadores: {
        total_tramites: num(k.total), pendientes: num(k.pendientes), en_proceso: num(k.en_proceso), finalizados: num(k.finalizados),
        criticos: num(k.criticos), retrasados: num(k.retrasados),
        tiempo_promedio_atencion_dias: k.promedio_atencion === null ? null : Number(Number(k.promedio_atencion).toFixed(1)),
        total_ciudadanos: num(ciudadanos?.n),
      },
      por_mes: porMes.map((f) => ({ mes: f.mes, total: num(f.total) })),
      por_estado: porEstado.map((f) => ({ estado: f.estado, total: num(f.total) })),
      por_area: porArea.map((f) => ({ sigla: f.sigla, nombre: f.nombre, total: num(f.total) })),
      evolucion_tiempo: tiempo.map((f) => ({ mes: f.mes, dias: num(f.dias) })),
      prioridades: prioridades.map((f) => ({ prioridad: f.prioridad, total: num(f.total) })),
    };
  }

  if (usuario.permisos.includes('convocatorias.ver')) {
    const s = await consultarUno<any>(
      `SELECT (SELECT COUNT(*) FROM convocatorias WHERE estado = 'publicada') AS convocatorias_abiertas,
              (SELECT COUNT(*) FROM convocatorias WHERE estado = 'cerrada') AS convocatorias_cerradas,
              (SELECT COUNT(*) FROM postulantes) AS total_postulantes,
              (SELECT COUNT(*) FROM curriculos) AS curriculos_recibidos,
              (SELECT COUNT(*) FROM postulaciones WHERE estado = 'en_evaluacion') AS candidatos_en_evaluacion,
              (SELECT COUNT(DISTINCT curriculo_id) FROM resultados_ml) AS candidatos_evaluados,
              (SELECT COUNT(*) FROM postulaciones WHERE estado = 'preseleccionado') AS preseleccionados`);
    const porConv = await consultar<any>(`SELECT c.codigo, c.puesto, COUNT(pl.id) AS total FROM convocatorias c LEFT JOIN postulaciones pl ON pl.convocatoria_id = c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 8`);
    const resultados = await consultar<any>('SELECT estado, COUNT(*) AS total FROM postulaciones GROUP BY estado');
    respuesta.seleccion = {
      indicadores: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, num(v)])),
      postulantes_por_convocatoria: porConv.map((f) => ({ codigo: f.codigo, puesto: f.puesto, total: num(f.total) })),
      resultados_seleccion: resultados.map((f) => ({ estado: f.estado, total: num(f.total) })),
    };
  }
  res.json(respuesta);
}

export async function calendario(req: Request, res: Response) {
  const { anio, mes } = z.object({ anio: z.coerce.number().int().min(2020).max(2100), mes: z.coerce.number().int().min(1).max(12) }).parse(req.query);
  const a = filtroAlcance(req.usuario!);
  const inicio = `${anio}-${String(mes).padStart(2, '0')}-01`;
  const eventos: any[] = [];
  if (req.usuario!.permisos.includes('tramites.ver')) {
    const venc = await consultar<any>(
      `SELECT t.id, t.codigo, t.asunto, t.fecha_limite, t.estado, t.prioridad FROM tramites t
        WHERE t.anulado = 0 AND t.estado <> 'finalizado' AND t.fecha_limite >= ? AND t.fecha_limite < DATE_ADD(?, INTERVAL 1 MONTH) ${a.sql} ORDER BY t.fecha_limite`,
      [inicio, inicio, ...a.parametros]);
    for (const v of venc) eventos.push({ tipo: 'vencimiento', fecha: new Date(v.fecha_limite).toISOString().slice(0, 10), titulo: `Vence ${v.codigo}`, detalle: v.asunto, prioridad: v.prioridad, tramite_id: v.id });
  }
  if (req.usuario!.permisos.includes('convocatorias.ver')) {
    const cierres = await consultar<any>("SELECT codigo, puesto, fecha_cierre FROM convocatorias WHERE estado = 'publicada' AND fecha_cierre >= ? AND fecha_cierre < DATE_ADD(?, INTERVAL 1 MONTH)", [inicio, inicio]);
    for (const c of cierres) eventos.push({ tipo: 'cierre_convocatoria', fecha: new Date(c.fecha_cierre).toISOString().slice(0, 10), titulo: `Cierra ${c.codigo}`, detalle: c.puesto });
    const entrevistas = await consultar<any>(
      `SELECT e.fecha_hora, e.lugar, CONCAT(p.nombres, ' ', p.apellidos) AS postulante FROM entrevistas e
         JOIN postulaciones pl ON pl.id = e.postulacion_id JOIN postulantes p ON p.id = pl.postulante_id
        WHERE e.fecha_hora >= ? AND e.fecha_hora < DATE_ADD(?, INTERVAL 1 MONTH)`, [inicio, inicio]);
    for (const e of entrevistas) eventos.push({ tipo: 'entrevista', fecha: new Date(e.fecha_hora).toISOString().slice(0, 10), titulo: `Entrevista: ${e.postulante}`, detalle: e.lugar ?? '' });
  }
  res.json({ anio, mes, eventos: eventos.sort((x, y) => x.fecha.localeCompare(y.fecha)) });
}
