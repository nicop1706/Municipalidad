import { Request, Response } from 'express';
import { z } from 'zod';
import { fechaISO } from '../validaciones/comunes';
import { generarExcel, generarPdf, REPORTES } from '../servicios/reportes.servicio';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { ErrorHttp, noEncontrado, prohibido } from '../utilidades/errores';

export async function catalogo(req: Request, res: Response) {
  res.json(Object.entries(REPORTES).filter(([, d]) => req.usuario!.permisos.includes(d.permiso)).map(([clave, d]) => ({ clave, titulo: d.titulo })));
}

export async function generar(req: Request, res: Response) {
  const tipo = String(req.params.tipo);
  const def = REPORTES[tipo];
  if (!def) throw noEncontrado('Reporte');
  if (!req.usuario!.permisos.includes(def.permiso)) throw prohibido('No tiene permiso para este reporte');
  const f = z.object({
    formato: z.enum(['json', 'pdf', 'xlsx']).default('json'),
    desde: fechaISO.optional(),
    hasta: fechaISO.optional(),
    area_id: z.coerce.number().int().positive().optional(),
  }).parse(req.query);
  if (f.desde && f.hasta && f.hasta < f.desde) throw new ErrorHttp(400, 'La fecha "hasta" no puede ser anterior a "desde"');
  const filas = await def.consultar({ desde: f.desde, hasta: f.hasta, area_id: f.area_id }, req.usuario!);
  await registrarAuditoria({ req, accion: `exportar_${f.formato}`, entidad: 'reportes', entidadId: tipo, cambios: { filas: filas.length, desde: f.desde, hasta: f.hasta } });
  if (f.formato === 'json') return res.json({ tipo, titulo: def.titulo, columnas: def.columnas, total: filas.length, datos: filas.slice(0, 500) });
  const nombre = `reporte-${tipo}-${new Date().toISOString().slice(0, 10)}`;
  if (f.formato === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}.xlsx"`);
    return res.send(await generarExcel(def, filas));
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${nombre}.pdf"`);
  res.send(await generarPdf(def, filas));
}
