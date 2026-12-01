import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, ejecutar } from '../configuracion/base_datos';
import { idEntero } from '../validaciones/comunes';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { ErrorHttp, noEncontrado } from '../utilidades/errores';

/** Reglas de validación de cada parámetro editable. */
const REGLAS_PARAMETROS: Record<string, (v: string) => string | null> = {
  'institucion.nombre': (v) => (v.length >= 3 && v.length <= 200 ? null : 'Debe tener entre 3 y 200 caracteres'),
  'institucion.eslogan': (v) => (v.length <= 200 ? null : 'Máximo 200 caracteres'),
  'plazos.dias_alerta_vencimiento': (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 30 ? null : 'Debe ser un entero entre 1 y 30'),
  'notificaciones.correo_activo': (v) => (['true', 'false'].includes(v) ? null : 'Debe ser true o false'),
  'notificaciones.interna_activa': (v) => (['true', 'false'].includes(v) ? null : 'Debe ser true o false'),
  'ml.umbral_riesgo_retraso': (v) => (Number(v) > 0 && Number(v) < 1 ? null : 'Debe ser un número entre 0 y 1'),
  'ml.minimo_filas_historicas': (v) => (/^\d+$/.test(v) && Number(v) >= 30 ? null : 'Debe ser un entero de al menos 30'),
  'seleccion.umbral_preseleccion': (v) => (/^\d+$/.test(v) && Number(v) <= 100 ? null : 'Debe ser un entero entre 0 y 100'),
};

export async function listarParametros(_req: Request, res: Response) {
  res.json(await consultar('SELECT clave, valor, descripcion, actualizado_en FROM configuracion ORDER BY clave'));
}

/** Datos institucionales visibles sin sesión (pantalla de inicio de sesión). */
export async function institucional(_req: Request, res: Response) {
  const filas = await consultar<{ clave: string; valor: string }>("SELECT clave, valor FROM configuracion WHERE clave LIKE 'institucion.%'");
  res.json(Object.fromEntries(filas.map((f) => [f.clave.replace('institucion.', ''), f.valor])));
}

export async function actualizarParametros(req: Request, res: Response) {
  const entradas = z.record(z.string(), z.string().trim()).parse(req.body);
  const errores: { campo: string; mensaje: string }[] = [];
  for (const [clave, valor] of Object.entries(entradas)) {
    const regla = REGLAS_PARAMETROS[clave];
    if (!regla) errores.push({ campo: clave, mensaje: 'Parámetro desconocido' });
    else {
      const msg = regla(valor);
      if (msg) errores.push({ campo: clave, mensaje: msg });
    }
  }
  if (errores.length) throw new ErrorHttp(400, 'Hay parámetros con valores inválidos', errores);
  for (const [clave, valor] of Object.entries(entradas)) await ejecutar('UPDATE configuracion SET valor = ? WHERE clave = ?', [valor, clave]);
  await registrarAuditoria({ req, accion: 'actualizar_parametros', entidad: 'configuracion', cambios: entradas });
  res.json({ mensaje: 'Parámetros actualizados' });
}

const esquemaCategoria = z.object({
  nombre: z.string().trim().min(3).max(120),
  descripcion: z.string().trim().max(255).optional().nullable(),
  area_id: idEntero,
  plazo_dias: z.number().int().min(1).max(365),
  complejidad_base: z.number().int().min(1).max(5),
  documentos_requeridos: z.number().int().min(0).max(30),
  activa: z.boolean().default(true),
});

export async function crearCategoria(req: Request, res: Response) {
  const d = esquemaCategoria.parse(req.body);
  const r = await ejecutar('INSERT INTO categorias_tramites (nombre, descripcion, area_id, plazo_dias, complejidad_base, documentos_requeridos, activa) VALUES (?, ?, ?, ?, ?, ?, ?)', [d.nombre, d.descripcion ?? null, d.area_id, d.plazo_dias, d.complejidad_base, d.documentos_requeridos, d.activa ? 1 : 0]);
  await registrarAuditoria({ req, accion: 'crear', entidad: 'categorias_tramites', entidadId: r.insertId, cambios: d });
  res.status(201).json({ id: r.insertId });
}

export async function actualizarCategoria(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const d = esquemaCategoria.parse(req.body);
  const r = await ejecutar('UPDATE categorias_tramites SET nombre = ?, descripcion = ?, area_id = ?, plazo_dias = ?, complejidad_base = ?, documentos_requeridos = ?, activa = ? WHERE id = ?', [d.nombre, d.descripcion ?? null, d.area_id, d.plazo_dias, d.complejidad_base, d.documentos_requeridos, d.activa ? 1 : 0, id]);
  if (!r.affectedRows) throw noEncontrado('Categoría');
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'categorias_tramites', entidadId: id, cambios: d });
  res.json({ mensaje: 'Categoría actualizada' });
}
