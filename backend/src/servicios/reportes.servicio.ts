import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { COLOR_PDF, dibujarCabecera, dibujarPies } from '../utilidades/pdf';
import { consultar } from '../configuracion/base_datos';
import { UsuarioAutenticado } from '../tipos';
import { enmascararDocumento } from '../validaciones/comunes';
import { filtroAlcance } from './tramites.servicio';

export interface Columna { clave: string; titulo: string; ancho?: number }
export interface Filtros { desde?: string; hasta?: string; area_id?: number }
export interface DefinicionReporte {
  titulo: string;
  permiso: string;
  columnas: Columna[];
  consultar: (f: Filtros, u: UsuarioAutenticado) => Promise<Record<string, any>[]>;
}

const fecha = (v: unknown) => (v ? new Date(v as any).toISOString().slice(0, 10) : '');
const condicionFecha = (campo: string, f: Filtros, par: unknown[]) => {
  let sql = '';
  if (f.desde) { sql += ` AND ${campo} >= ?`; par.push(f.desde); }
  if (f.hasta) { sql += ` AND ${campo} < DATE_ADD(?, INTERVAL 1 DAY)`; par.push(f.hasta); }
  return sql;
};

export const REPORTES: Record<string, DefinicionReporte> = {
  tramites: {
    titulo: 'Reporte de trámites',
    permiso: 'tramites.ver',
    columnas: [
      { clave: 'codigo', titulo: 'Código' }, { clave: 'asunto', titulo: 'Asunto', ancho: 3 }, { clave: 'categoria', titulo: 'Categoría', ancho: 2 },
      { clave: 'area', titulo: 'Área', ancho: 2 }, { clave: 'estado', titulo: 'Estado' }, { clave: 'prioridad', titulo: 'Prioridad' },
      { clave: 'fecha_registro', titulo: 'Registro' }, { clave: 'fecha_limite', titulo: 'Límite' },
    ],
    async consultar(f, u) {
      const a = filtroAlcance(u);
      const par: unknown[] = [...a.parametros];
      let extra = condicionFecha('t.fecha_registro', f, par);
      if (f.area_id) { extra += ' AND t.area_id = ?'; par.push(f.area_id); }
      const filas = await consultar<any>(
        `SELECT t.codigo, t.asunto, ct.nombre AS categoria, ar.nombre AS area, t.estado, t.prioridad, t.fecha_registro, t.fecha_limite
           FROM tramites t JOIN categorias_tramites ct ON ct.id = t.categoria_id JOIN areas ar ON ar.id = t.area_id
          WHERE t.anulado = 0 ${a.sql} ${extra} ORDER BY t.fecha_registro DESC LIMIT 5000`, par);
      return filas.map((r) => ({ ...r, fecha_registro: fecha(r.fecha_registro), fecha_limite: fecha(r.fecha_limite) }));
    },
  },
  ciudadanos: {
    titulo: 'Reporte de ciudadanos (documentos enmascarados)',
    permiso: 'ciudadanos.ver',
    columnas: [
      { clave: 'documento', titulo: 'Documento' }, { clave: 'nombre', titulo: 'Nombre', ancho: 3 }, { clave: 'correo', titulo: 'Correo', ancho: 3 },
      { clave: 'total_tramites', titulo: 'Trámites' }, { clave: 'registrado', titulo: 'Registrado' },
    ],
    async consultar(f) {
      const par: unknown[] = [];
      const extra = condicionFecha('c.creado_en', f, par);
      const filas = await consultar<any>(
        `SELECT c.tipo_documento, c.numero_documento, CONCAT(c.apellidos, ', ', c.nombres) AS nombre, c.correo,
                (SELECT COUNT(*) FROM tramites t WHERE t.ciudadano_id = c.id) AS total_tramites, c.creado_en
           FROM ciudadanos c WHERE 1=1 ${extra} ORDER BY c.apellidos LIMIT 5000`, par);
      return filas.map((r) => ({ documento: `${r.tipo_documento} ${enmascararDocumento(r.numero_documento)}`, nombre: r.nombre, correo: r.correo ?? '', total_tramites: Number(r.total_tramites), registrado: fecha(r.creado_en) }));
    },
  },
  areas: {
    titulo: 'Reporte por áreas',
    permiso: 'areas.ver',
    columnas: [
      { clave: 'area', titulo: 'Área', ancho: 3 }, { clave: 'trabajadores', titulo: 'Personal' }, { clave: 'total', titulo: 'Trámites' },
      { clave: 'abiertos', titulo: 'Abiertos' }, { clave: 'retrasados', titulo: 'Retrasados' }, { clave: 'finalizados', titulo: 'Finalizados' }, { clave: 'promedio_dias', titulo: 'Prom. días' },
    ],
    async consultar() {
      const filas = await consultar<any>(
        `SELECT a.nombre AS area, (SELECT COUNT(*) FROM trabajadores w WHERE w.area_id = a.id AND w.activo = 1) AS trabajadores,
                COUNT(t.id) AS total, SUM(t.estado <> 'finalizado' AND t.anulado = 0) AS abiertos,
                SUM(t.estado <> 'finalizado' AND t.anulado = 0 AND t.fecha_limite < UTC_DATE()) AS retrasados,
                SUM(t.estado = 'finalizado') AS finalizados,
                ROUND(AVG(CASE WHEN t.estado = 'finalizado' THEN DATEDIFF(t.fecha_finalizacion, t.fecha_registro) END), 1) AS promedio_dias
           FROM areas a LEFT JOIN tramites t ON t.area_id = a.id AND t.anulado = 0 GROUP BY a.id ORDER BY a.nombre`);
      return filas.map((r) => ({ ...r, abiertos: Number(r.abiertos ?? 0), retrasados: Number(r.retrasados ?? 0), finalizados: Number(r.finalizados ?? 0), promedio_dias: r.promedio_dias ?? '' }));
    },
  },
  tiempos_atencion: {
    titulo: 'Tiempos de atención por categoría',
    permiso: 'tramites.ver',
    columnas: [
      { clave: 'categoria', titulo: 'Categoría', ancho: 3 }, { clave: 'finalizados', titulo: 'Finalizados' }, { clave: 'promedio', titulo: 'Prom. días' },
      { clave: 'minimo', titulo: 'Mín.' }, { clave: 'maximo', titulo: 'Máx.' }, { clave: 'plazo', titulo: 'Plazo' }, { clave: 'a_tiempo', titulo: '% a tiempo' },
    ],
    async consultar(f, u) {
      const a = filtroAlcance(u);
      const par: unknown[] = [...a.parametros];
      const extra = condicionFecha('t.fecha_registro', f, par);
      const filas = await consultar<any>(
        `SELECT ct.nombre AS categoria, COUNT(*) AS finalizados, ROUND(AVG(DATEDIFF(t.fecha_finalizacion, t.fecha_registro)), 1) AS promedio,
                MIN(DATEDIFF(t.fecha_finalizacion, t.fecha_registro)) AS minimo, MAX(DATEDIFF(t.fecha_finalizacion, t.fecha_registro)) AS maximo,
                ct.plazo_dias AS plazo, ROUND(100 * AVG(DATE(t.fecha_finalizacion) <= t.fecha_limite), 1) AS a_tiempo
           FROM tramites t JOIN categorias_tramites ct ON ct.id = t.categoria_id
          WHERE t.estado = 'finalizado' AND t.anulado = 0 ${a.sql} ${extra} GROUP BY ct.id ORDER BY ct.nombre`, par);
      return filas;
    },
  },
  retrasos: {
    titulo: 'Trámites retrasados',
    permiso: 'tramites.ver',
    columnas: [
      { clave: 'codigo', titulo: 'Código' }, { clave: 'asunto', titulo: 'Asunto', ancho: 3 }, { clave: 'area', titulo: 'Área', ancho: 2 },
      { clave: 'responsable', titulo: 'Responsable', ancho: 2 }, { clave: 'estado', titulo: 'Estado' }, { clave: 'fecha_limite', titulo: 'Límite' }, { clave: 'dias_retraso', titulo: 'Días de retraso' },
    ],
    async consultar(_f, u) {
      const a = filtroAlcance(u);
      const filas = await consultar<any>(
        `SELECT t.codigo, t.asunto, ar.nombre AS area, CONCAT(w.nombres, ' ', w.apellidos) AS responsable, t.estado, t.fecha_limite,
                DATEDIFF(UTC_DATE(), t.fecha_limite) AS dias_retraso
           FROM tramites t JOIN areas ar ON ar.id = t.area_id LEFT JOIN trabajadores w ON w.id = t.trabajador_id
          WHERE t.anulado = 0 AND t.estado <> 'finalizado' AND t.fecha_limite < UTC_DATE() ${a.sql} ORDER BY dias_retraso DESC LIMIT 5000`, a.parametros);
      return filas.map((r) => ({ ...r, responsable: r.responsable ?? 'Sin asignar', fecha_limite: fecha(r.fecha_limite) }));
    },
  },
  predicciones: {
    titulo: 'Predicciones del motor de ML (apoyo a la decisión)',
    permiso: 'predicciones.ver',
    columnas: [
      { clave: 'codigo', titulo: 'Código' }, { clave: 'categoria', titulo: 'Categoría', ancho: 2 }, { clave: 'estado', titulo: 'Estado' },
      { clave: 'dias_estimados', titulo: 'Días estimados' }, { clave: 'riesgo', titulo: 'Riesgo retraso' }, { clave: 'prioridad_sugerida', titulo: 'Prioridad sugerida' },
      { clave: 'prioridad_vigente', titulo: 'Prioridad vigente' }, { clave: 'anomalia', titulo: 'Anomalía' },
    ],
    async consultar(_f, u) {
      const a = filtroAlcance(u);
      const filas = await consultar<any>(
        `SELECT t.codigo, ct.nombre AS categoria, t.estado, p.dias_estimados, p.riesgo_retraso, p.prioridad_sugerida, t.prioridad AS prioridad_vigente, p.es_anomalia
           FROM tramites t JOIN categorias_tramites ct ON ct.id = t.categoria_id
           JOIN predicciones_ml p ON p.id = (SELECT MAX(x.id) FROM predicciones_ml x WHERE x.tramite_id = t.id)
          WHERE t.anulado = 0 AND t.estado <> 'finalizado' ${a.sql} ORDER BY p.riesgo_retraso DESC LIMIT 5000`, a.parametros);
      return filas.map((r) => ({ codigo: r.codigo, categoria: r.categoria, estado: r.estado, dias_estimados: r.dias_estimados, riesgo: `${Math.round(Number(r.riesgo_retraso) * 100)}%`, prioridad_sugerida: r.prioridad_sugerida, prioridad_vigente: r.prioridad_vigente, anomalia: r.es_anomalia ? 'Sí' : 'No' }));
    },
  },
  convocatorias: {
    titulo: 'Reporte de convocatorias',
    permiso: 'convocatorias.ver',
    columnas: [
      { clave: 'codigo', titulo: 'Código' }, { clave: 'puesto', titulo: 'Puesto', ancho: 3 }, { clave: 'estado', titulo: 'Estado' }, { clave: 'vacantes', titulo: 'Vacantes' },
      { clave: 'postulaciones', titulo: 'Postulaciones' }, { clave: 'preseleccionados', titulo: 'Preselecc.' }, { clave: 'seleccionados', titulo: 'Selecc.' }, { clave: 'fecha_cierre', titulo: 'Cierre' },
    ],
    async consultar(f) {
      const par: unknown[] = [];
      const extra = condicionFecha('c.fecha_inicio', f, par);
      const filas = await consultar<any>(
        `SELECT c.codigo, c.puesto, c.estado, c.vacantes, COUNT(pl.id) AS postulaciones, SUM(pl.estado = 'preseleccionado') AS preseleccionados,
                SUM(pl.estado = 'seleccionado') AS seleccionados, c.fecha_cierre
           FROM convocatorias c LEFT JOIN postulaciones pl ON pl.convocatoria_id = c.id WHERE 1=1 ${extra} GROUP BY c.id ORDER BY c.id DESC`, par);
      return filas.map((r) => ({ ...r, preseleccionados: Number(r.preseleccionados ?? 0), seleccionados: Number(r.seleccionados ?? 0), fecha_cierre: fecha(r.fecha_cierre) }));
    },
  },
  postulantes: {
    titulo: 'Reporte de postulantes (documentos enmascarados)',
    permiso: 'postulantes.ver',
    columnas: [
      { clave: 'documento', titulo: 'Documento' }, { clave: 'nombre', titulo: 'Nombre', ancho: 3 }, { clave: 'convocatoria', titulo: 'Convocatoria', ancho: 2 },
      { clave: 'estado', titulo: 'Estado' }, { clave: 'registrado', titulo: 'Postuló' },
    ],
    async consultar(f) {
      const par: unknown[] = [];
      const extra = condicionFecha('pl.creado_en', f, par);
      const filas = await consultar<any>(
        `SELECT po.tipo_documento, po.numero_documento, CONCAT(po.apellidos, ', ', po.nombres) AS nombre, c.codigo AS convocatoria, pl.estado, pl.creado_en
           FROM postulaciones pl JOIN postulantes po ON po.id = pl.postulante_id JOIN convocatorias c ON c.id = pl.convocatoria_id
          WHERE 1=1 ${extra} ORDER BY pl.creado_en DESC LIMIT 5000`, par);
      return filas.map((r) => ({ documento: `${r.tipo_documento} ${enmascararDocumento(r.numero_documento)}`, nombre: r.nombre, convocatoria: r.convocatoria, estado: r.estado, registrado: fecha(r.creado_en) }));
    },
  },
  evaluaciones: {
    titulo: 'Evaluaciones de currículos (coincidencia con requisitos)',
    permiso: 'postulantes.ver',
    columnas: [
      { clave: 'convocatoria', titulo: 'Convocatoria' }, { clave: 'postulante', titulo: 'Postulante', ancho: 3 }, { clave: 'coincidencia', titulo: '% coincidencia' },
      { clave: 'cumplidos', titulo: 'Req. cumplidos' }, { clave: 'pendientes', titulo: 'Req. pendientes' }, { clave: 'puntaje_humano', titulo: 'Puntaje humano' }, { clave: 'estado', titulo: 'Estado' },
    ],
    async consultar(f) {
      const par: unknown[] = [];
      const extra = condicionFecha('r.creado_en', f, par);
      const filas = await consultar<any>(
        `SELECT c.codigo AS convocatoria, CONCAT(po.apellidos, ', ', po.nombres) AS postulante, r.porcentaje_coincidencia AS coincidencia,
                r.requisitos_cumplidos, r.requisitos_pendientes, pl.estado,
                (SELECT ROUND(AVG(e.puntaje), 1) FROM evaluaciones_curriculos e WHERE e.postulacion_id = pl.id) AS puntaje_humano
           FROM resultados_ml r JOIN convocatorias c ON c.id = r.convocatoria_id JOIN curriculos cv ON cv.id = r.curriculo_id
           JOIN postulantes po ON po.id = cv.postulante_id JOIN postulaciones pl ON pl.curriculo_id = cv.id AND pl.convocatoria_id = c.id
          WHERE 1=1 ${extra} ORDER BY c.id DESC, r.porcentaje_coincidencia DESC LIMIT 5000`, par);
      const cuenta = (v: unknown) => { try { const x = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(x) ? x.length : 0; } catch { return 0; } };
      return filas.map((r) => ({ convocatoria: r.convocatoria, postulante: r.postulante, coincidencia: `${Number(r.coincidencia).toFixed(1)}%`, cumplidos: cuenta(r.requisitos_cumplidos), pendientes: cuenta(r.requisitos_pendientes), puntaje_humano: r.puntaje_humano ?? '', estado: r.estado }));
    },
  },
};

export async function generarExcel(def: DefinicionReporte, filas: Record<string, any>[]): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Municipalidad de Yau';
  const hoja = libro.addWorksheet('Reporte');
  hoja.addRow([def.titulo]).font = { bold: true, size: 14 };
  hoja.addRow([`Generado: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`]);
  hoja.addRow([]);
  const cab = hoja.addRow(def.columnas.map((c) => c.titulo));
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3D5750' } }; });
  for (const f of filas) hoja.addRow(def.columnas.map((c) => f[c.clave] ?? ''));
  def.columnas.forEach((c, i) => { hoja.getColumn(i + 1).width = 12 * (c.ancho ?? 1) + 6; });
  hoja.views = [{ state: 'frozen', ySplit: 4 }];
  return Buffer.from(await libro.xlsx.writeBuffer());
}

export function generarPdf(def: DefinicionReporte, filas: Record<string, any>[]): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true });
    const trozos: Buffer[] = [];
    doc.on('data', (t) => trozos.push(t));
    doc.on('end', () => resolver(Buffer.concat(trozos)));
    doc.on('error', rechazar);
    const ancho = doc.page.width - 72;
    const pesos = def.columnas.map((c) => c.ancho ?? 1);
    const total = pesos.reduce((a, b) => a + b, 0);
    const anchos = pesos.map((p) => (p / total) * ancho);
    const alturaBanda = 70;
    doc.rect(0, 0, doc.page.width, alturaBanda).fill(COLOR_PDF.verde);
    doc.rect(0, alturaBanda, doc.page.width, 3).fill(COLOR_PDF.oro);
    doc.fillColor('#ffffff').font('Helvetica').fontSize(8).text('MUNICIPALIDAD DE YAU', 36, 16, { characterSpacing: 1.5 });
    doc.font('Helvetica-Bold').fontSize(17).text(def.titulo, 36, 30, { width: doc.page.width - 72 });
    doc.font('Helvetica').fontSize(8).fillColor('#dbe8e4').text(`Generado: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${filas.length} registro(s)`, 36, 54);
    doc.y = alturaBanda + 16; doc.x = 36;
    const dibujarFila = (valores: string[], cabecera: boolean) => {
      const y = doc.y;
      let x = 36;
      const alto = cabecera ? 16 : 14;
      if (y + alto > doc.page.height - 50) { doc.addPage(); doc.y = 40; return dibujarFila(valores, cabecera); }
      if (cabecera) doc.rect(36, y - 2, ancho, alto).fill(COLOR_PDF.verde);
      doc.fillColor(cabecera ? '#fff' : '#000').fontSize(8).font(cabecera ? 'Helvetica-Bold' : 'Helvetica');
      valores.forEach((v, i) => { doc.text(String(v ?? '').slice(0, 60), x + 2, y, { width: anchos[i] - 4, height: alto - 2, ellipsis: true, lineBreak: false }); x += anchos[i]; });
      doc.y = y + alto;
      if (!cabecera) doc.moveTo(36, doc.y - 2).lineTo(36 + ancho, doc.y - 2).strokeColor('#dbe8e4').lineWidth(0.5).stroke();
    };
    dibujarFila(def.columnas.map((c) => c.titulo), true);
    for (const f of filas) dibujarFila(def.columnas.map((c) => String(f[c.clave] ?? '')), false);
    if (!filas.length) doc.moveDown().fillColor('#666').text('No hay datos para los filtros seleccionados.');
    dibujarPies(doc, 'Municipalidad de Yau', 'Reporte generado por el sistema');
    doc.end();
  });
}
