import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno } from '../configuracion/base_datos';
import { ETIQUETAS_ESTADO } from '../servicios/tramites.servicio';
import { noEncontrado } from '../utilidades/errores';
import { aFechaSql } from '../utilidades/codigos';

const num = (v: unknown) => Number(v ?? 0);

/** Seguimiento público: exige el código de seguimiento Y el documento de identidad del solicitante. */
export async function seguimiento(req: Request, res: Response) {
  const codigo = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{12}$/, 'El código de seguimiento tiene 12 caracteres').parse(req.params.codigo);
  const documento = z.string().trim().min(6).max(15).parse(req.query.documento);
  const t = await consultarUno<any>(
    `SELECT t.id, t.codigo, t.asunto, t.estado, t.fecha_registro, t.fecha_limite, t.fecha_finalizacion, ct.nombre AS categoria, a.nombre AS area
       FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id JOIN categorias_tramites ct ON ct.id = t.categoria_id JOIN areas a ON a.id = t.area_id
      WHERE t.codigo_seguimiento = ? AND c.numero_documento = ? AND t.anulado = 0`, [codigo, documento]);
  if (!t) throw noEncontrado('Trámite (verifique el código y el documento de identidad)');
  const historial = await consultar('SELECT fecha, accion, estado_nuevo, detalle FROM historial_tramites WHERE tramite_id = ? AND visible_ciudadano = 1 ORDER BY fecha DESC, id DESC', [t.id]);
  const { id: _id, ...publico } = t;
  res.json({ ...publico, estado_etiqueta: ETIQUETAS_ESTADO[t.estado as keyof typeof ETIQUETAS_ESTADO], historial });
}

/** Indicadores públicos agregados (transparencia). No contienen datos personales. */
export async function indicadores(_req: Request, res: Response) {
  const k = await consultarUno<any>(
    `SELECT COUNT(*) AS total, SUM(estado = 'finalizado') AS finalizados,
            SUM(estado <> 'finalizado') AS en_tramite,
            AVG(CASE WHEN estado = 'finalizado' THEN DATEDIFF(fecha_finalizacion, fecha_registro) END) AS promedio_dias,
            SUM(estado = 'finalizado' AND DATE(fecha_finalizacion) <= fecha_limite) AS finalizados_a_tiempo
       FROM tramites WHERE anulado = 0 AND es_sintetico IN (0, 1)`);
  const porArea = await consultar<any>(
    `SELECT a.nombre, COUNT(t.id) AS total, SUM(t.estado = 'finalizado') AS finalizados,
            ROUND(AVG(CASE WHEN t.estado = 'finalizado' THEN DATEDIFF(t.fecha_finalizacion, t.fecha_registro) END), 1) AS promedio_dias
       FROM areas a LEFT JOIN tramites t ON t.area_id = a.id AND t.anulado = 0 WHERE a.activa = 1 GROUP BY a.id ORDER BY a.nombre`);
  const porMes = await consultar<any>("SELECT DATE_FORMAT(fecha_registro, '%Y-%m') AS mes, COUNT(*) AS total FROM tramites WHERE anulado = 0 AND fecha_registro >= DATE_SUB(DATE_FORMAT(UTC_DATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY mes ORDER BY mes");
  const sat = await consultarUno<any>('SELECT COUNT(*) AS respuestas, AVG(puntaje) AS promedio FROM encuestas_satisfaccion');
  const conv = await consultarUno<any>("SELECT COUNT(*) AS abiertas FROM convocatorias WHERE estado = 'publicada'");
  const sinteticos = await consultarUno<any>('SELECT SUM(es_sintetico = 1) AS s, COUNT(*) AS t FROM tramites');
  res.json({
    generado_en: new Date().toISOString(),
    tramites: {
      total: num(k.total), finalizados: num(k.finalizados), en_tramite: num(k.en_tramite),
      promedio_dias_atencion: k.promedio_dias === null ? null : Number(Number(k.promedio_dias).toFixed(1)),
      porcentaje_a_tiempo: num(k.finalizados) ? Number(((num(k.finalizados_a_tiempo) / num(k.finalizados)) * 100).toFixed(1)) : null,
    },
    por_area: porArea.map((f) => ({ nombre: f.nombre, total: num(f.total), finalizados: num(f.finalizados), promedio_dias: f.promedio_dias === null ? null : Number(f.promedio_dias) })),
    por_mes: porMes.map((f) => ({ mes: f.mes, total: num(f.total) })),
    satisfaccion: { respuestas: num(sat?.respuestas), promedio: sat?.promedio === null ? null : Number(Number(sat.promedio).toFixed(2)) },
    convocatorias_abiertas: num(conv?.abiertas),
    aviso_datos_demostracion: num(sinteticos?.s) > 0 ? 'Parte de los datos mostrados son sintéticos, generados para demostración. No son información oficial.' : null,
  });
}

export async function convocatoriasAbiertas(_req: Request, res: Response) {
  const hoy = aFechaSql(new Date());
  const datos = await consultar<any>(
    `SELECT c.id, c.codigo, c.puesto, c.descripcion, c.formacion_requerida, c.anios_experiencia_minimos, c.vacantes, c.fecha_inicio, c.fecha_cierre, a.nombre AS area
       FROM convocatorias c LEFT JOIN areas a ON a.id = c.area_id
      WHERE c.estado = 'publicada' AND c.fecha_inicio <= ? AND c.fecha_cierre >= ? ORDER BY c.fecha_cierre`, [hoy, hoy]);
  for (const c of datos) {
    c.requisitos = await consultar('SELECT tipo, descripcion, obligatorio FROM requisitos_convocatoria WHERE convocatoria_id = ? ORDER BY id', [c.id]);
  }
  res.json(datos);
}

export async function categorias(_req: Request, res: Response) {
  res.json(await consultar(
    `SELECT ct.id, ct.nombre, ct.descripcion, ct.plazo_dias, ct.documentos_requeridos, a.nombre AS area
       FROM categorias_tramites ct JOIN areas a ON a.id = ct.area_id WHERE ct.activa = 1 ORDER BY ct.nombre`));
}

// ---------------------------------------------------------------------
// Asistente de orientación ciudadana (basado en reglas; no genera información inventada)
// ---------------------------------------------------------------------
const normalizar = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const VACIAS = new Set(['de', 'la', 'el', 'los', 'las', 'un', 'una', 'para', 'por', 'con', 'del', 'que', 'en', 'y', 'o', 'quiero', 'necesito', 'como', 'cuanto', 'cual', 'es', 'se', 'mi', 'me', 'al', 'a']);

export async function chatbot(req: Request, res: Response) {
  const { mensaje } = z.object({ mensaje: z.string().trim().min(2).max(300) }).parse(req.body);
  const texto = normalizar(mensaje);
  const palabras = texto.split(/\s+/).filter((p) => p.length > 2 && !VACIAS.has(p));
  const tiene = (...claves: string[]) => claves.some((c) => texto.includes(c));

  if (tiene('seguimiento', 'estado de mi', 'consultar mi', 'como va mi')) {
    return res.json({ respuesta: 'Puede consultar el estado de su trámite en la opción "Seguimiento" con su código de seguimiento de 12 caracteres y su documento de identidad. Si tiene cuenta, también lo verá en "Mis trámites" del portal ciudadano.', sugerencias: ['¿Cómo creo una cuenta?', '¿Qué convocatorias hay?'] });
  }
  if (tiene('convocatoria', 'empleo', 'trabajo', 'postular', 'plaza', 'cv', 'curriculo')) {
    const n = await consultarUno<{ n: number }>("SELECT COUNT(*) AS n FROM convocatorias WHERE estado = 'publicada' AND fecha_cierre >= UTC_DATE()");
    return res.json({ respuesta: `Actualmente hay ${num(n?.n)} convocatoria(s) abierta(s). Puede verlas en la sección "Convocatorias", crear una cuenta de postulante y cargar su currículo en PDF o DOCX. La evaluación final siempre la realiza personal de la municipalidad.`, sugerencias: ['¿Cómo creo una cuenta?'] });
  }
  if (tiene('cuenta', 'registrar', 'registro', 'portal', 'crear usuario')) {
    return res.json({ respuesta: 'Para presentar solicitudes en línea, cree una cuenta en "Registrarme" con su documento de identidad y correo, y acepte el tratamiento de sus datos personales. Luego podrá presentar trámites y adjuntar documentos.', sugerencias: ['¿Qué trámites puedo realizar?'] });
  }

  const categorias = await consultar<any>('SELECT ct.nombre, ct.descripcion, ct.plazo_dias, ct.documentos_requeridos, a.nombre AS area FROM categorias_tramites ct JOIN areas a ON a.id = ct.area_id WHERE ct.activa = 1');
  const puntuadas = categorias
    .map((c) => {
      const base = new Set(normalizar(`${c.nombre} ${c.descripcion ?? ''}`).split(/\s+/));
      return { c, puntaje: palabras.filter((p) => base.has(p)).length };
    })
    .filter((x) => x.puntaje > 0)
    .sort((a, b) => b.puntaje - a.puntaje);

  if (puntuadas.length) {
    const c = puntuadas[0].c;
    return res.json({
      respuesta: `Trámite: ${c.nombre}. Lo atiende el área de ${c.area}. El plazo de atención referencial es de ${c.plazo_dias} días y requiere ${c.documentos_requeridos} documento(s) como mínimo. Para conocer exactamente cuáles son, consulte en Mesa de Partes o presente su solicitud en el portal y el personal le indicará si falta algo.`,
      sugerencias: puntuadas.slice(1, 3).map((x) => x.c.nombre),
    });
  }
  if (tiene('que tramites', 'tramites puedo', 'lista', 'opciones')) {
    return res.json({ respuesta: `Los trámites disponibles son: ${categorias.map((c) => c.nombre).join('; ')}.`, sugerencias: [] });
  }
  res.json({ respuesta: 'No encontré información sobre eso. Puedo orientarle sobre los trámites disponibles, plazos, seguimiento, cuentas del portal y convocatorias. Este es un asistente automático básico; para casos particulares acuda a Mesa de Partes.', sugerencias: ['¿Qué trámites puedo realizar?', '¿Cómo hago seguimiento?'] });
}
