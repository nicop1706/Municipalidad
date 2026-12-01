import { Request, Response } from 'express';
import { z } from 'zod';
import { consultar, consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { contrasenaSegura, idEntero, paginacion } from '../validaciones/comunes';
import { hashearContrasena } from '../servicios/autenticacion.servicio';
import { registrarAuditoria } from '../servicios/auditoria.servicio';
import { ErrorHttp, conflicto, noEncontrado, prohibido } from '../utilidades/errores';

const esquemaUsuario = z.object({
  correo: z.string().trim().email().max(160),
  nombres: z.string().trim().min(2).max(100),
  apellidos: z.string().trim().min(2).max(100),
  contrasena: contrasenaSegura,
  roles: z.array(z.string()).min(1, 'Seleccione al menos un rol'),
});

async function validarRoles(req: Request, codigos: string[]): Promise<number[]> {
  const filas = await consultar<{ id: number; codigo: string }>('SELECT id, codigo FROM roles WHERE codigo IN (?)', [codigos]);
  if (filas.length !== new Set(codigos).size) throw new ErrorHttp(400, 'Alguno de los roles indicados no existe');
  if (filas.some((r) => r.codigo === 'administrador_general') && !req.usuario!.roles.includes('administrador_general')) {
    throw prohibido('Solo un administrador general puede asignar ese rol');
  }
  return filas.map((f) => f.id);
}

export async function listar(req: Request, res: Response) {
  const { pagina, limite } = paginacion.parse(req.query);
  const busqueda = z.string().trim().max(100).optional().parse(req.query.busqueda);
  const rol = z.string().trim().max(60).optional().parse(req.query.rol);
  const condiciones: string[] = ['1=1'];
  const parametros: unknown[] = [];
  if (busqueda) {
    condiciones.push('(u.correo LIKE ? OR u.nombres LIKE ? OR u.apellidos LIKE ?)');
    parametros.push(`%${busqueda}%`, `%${busqueda}%`, `%${busqueda}%`);
  }
  if (rol) {
    condiciones.push('EXISTS (SELECT 1 FROM usuarios_roles x JOIN roles rr ON rr.id = x.rol_id WHERE x.usuario_id = u.id AND rr.codigo = ?)');
    parametros.push(rol);
  }
  const donde = condiciones.join(' AND ');
  const total = (await consultarUno<{ total: number }>(`SELECT COUNT(*) AS total FROM usuarios u WHERE ${donde}`, parametros))!.total;
  const filas = await consultar(
    `SELECT u.id, u.correo, u.nombres, u.apellidos, u.activo, u.ultimo_acceso, u.bloqueado_hasta, u.es_sintetico,
            GROUP_CONCAT(r.codigo ORDER BY r.id) AS roles
       FROM usuarios u
       LEFT JOIN usuarios_roles ur ON ur.usuario_id = u.id
       LEFT JOIN roles r ON r.id = ur.rol_id
      WHERE ${donde}
      GROUP BY u.id ORDER BY u.apellidos, u.nombres LIMIT ? OFFSET ?`,
    [...parametros, limite, (pagina - 1) * limite],
  );
  res.json({ total, pagina, limite, datos: filas.map((f: any) => ({ ...f, roles: f.roles ? String(f.roles).split(',') : [] })) });
}

export async function crear(req: Request, res: Response) {
  const datos = esquemaUsuario.parse(req.body);
  const rolesIds = await validarRoles(req, datos.roles);
  if (await consultarUno('SELECT id FROM usuarios WHERE correo = ?', [datos.correo.toLowerCase()])) throw conflicto('Ya existe un usuario con ese correo');
  const hash = await hashearContrasena(datos.contrasena);
  const id = await transaccion(async (conexion) => {
    const r = await ejecutar('INSERT INTO usuarios (correo, contrasena_hash, nombres, apellidos) VALUES (?, ?, ?, ?)', [datos.correo.toLowerCase(), hash, datos.nombres, datos.apellidos], conexion);
    for (const rolId of rolesIds) await ejecutar('INSERT INTO usuarios_roles (usuario_id, rol_id) VALUES (?, ?)', [r.insertId, rolId], conexion);
    return r.insertId;
  });
  await registrarAuditoria({ req, accion: 'crear', entidad: 'usuarios', entidadId: id, cambios: { correo: datos.correo, roles: datos.roles } });
  res.status(201).json({ id });
}

export async function actualizar(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const datos = esquemaUsuario.omit({ contrasena: true, correo: true }).extend({ activo: z.boolean() }).parse(req.body);
  const actual = await consultarUno('SELECT id FROM usuarios WHERE id = ?', [id]);
  if (!actual) throw noEncontrado('Usuario');
  if (id === req.usuario!.id && !datos.activo) throw new ErrorHttp(400, 'No puede desactivar su propia cuenta');
  const rolesIds = await validarRoles(req, datos.roles);
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE usuarios SET nombres = ?, apellidos = ?, activo = ?, version_sesion = version_sesion + IF(? = 0, 1, 0) WHERE id = ?', [datos.nombres, datos.apellidos, datos.activo ? 1 : 0, datos.activo ? 1 : 0, id], conexion);
    await ejecutar('DELETE FROM usuarios_roles WHERE usuario_id = ?', [id], conexion);
    for (const rolId of rolesIds) await ejecutar('INSERT INTO usuarios_roles (usuario_id, rol_id) VALUES (?, ?)', [id, rolId], conexion);
  });
  await registrarAuditoria({ req, accion: 'actualizar', entidad: 'usuarios', entidadId: id, cambios: { roles: datos.roles, activo: datos.activo } });
  res.json({ mensaje: 'Usuario actualizado' });
}

export async function restablecerContrasena(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { contrasena } = z.object({ contrasena: contrasenaSegura }).parse(req.body);
  const r = await ejecutar('UPDATE usuarios SET contrasena_hash = ?, intentos_fallidos = 0, bloqueado_hasta = NULL, version_sesion = version_sesion + 1 WHERE id = ?', [await hashearContrasena(contrasena), id]);
  if (!r.affectedRows) throw noEncontrado('Usuario');
  await registrarAuditoria({ req, accion: 'restablecer_contrasena_admin', entidad: 'usuarios', entidadId: id });
  res.json({ mensaje: 'Contraseña restablecida' });
}

export async function desbloquear(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const r = await ejecutar('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = ?', [id]);
  if (!r.affectedRows) throw noEncontrado('Usuario');
  await registrarAuditoria({ req, accion: 'desbloquear', entidad: 'usuarios', entidadId: id });
  res.json({ mensaje: 'Cuenta desbloqueada' });
}

export async function listarRoles(_req: Request, res: Response) {
  const roles = await consultar<any>('SELECT id, codigo, nombre, descripcion FROM roles ORDER BY id');
  const asignados = await consultar<{ rol_id: number; codigo: string }>('SELECT rp.rol_id, p.codigo FROM roles_permisos rp JOIN permisos p ON p.id = rp.permiso_id');
  const permisos = await consultar('SELECT id, codigo, descripcion FROM permisos ORDER BY codigo');
  res.json({
    roles: roles.map((r) => ({ ...r, permisos: asignados.filter((a) => a.rol_id === r.id).map((a) => a.codigo) })),
    permisos,
  });
}

export async function actualizarPermisosRol(req: Request, res: Response) {
  const id = idEntero.parse(req.params.id);
  const { permisos } = z.object({ permisos: z.array(z.string()) }).parse(req.body);
  const rol = await consultarUno<{ codigo: string }>('SELECT codigo FROM roles WHERE id = ?', [id]);
  if (!rol) throw noEncontrado('Rol');
  if (rol.codigo === 'administrador_general') throw prohibido('Los permisos del administrador general no pueden modificarse');
  const encontrados = permisos.length ? await consultar<{ id: number }>('SELECT id FROM permisos WHERE codigo IN (?)', [permisos]) : [];
  if (encontrados.length !== new Set(permisos).size) throw new ErrorHttp(400, 'Alguno de los permisos indicados no existe');
  await transaccion(async (conexion) => {
    await ejecutar('DELETE FROM roles_permisos WHERE rol_id = ?', [id], conexion);
    for (const p of encontrados) await ejecutar('INSERT INTO roles_permisos (rol_id, permiso_id) VALUES (?, ?)', [id, p.id], conexion);
  });
  await registrarAuditoria({ req, accion: 'actualizar_permisos', entidad: 'roles', entidadId: id, cambios: { permisos } });
  res.json({ mensaje: 'Permisos del rol actualizados' });
}
