import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { entorno } from '../configuracion/entorno';
import { consultar, consultarUno } from '../configuracion/base_datos';
import { UsuarioAutenticado } from '../tipos';
import { ErrorHttp } from '../utilidades/errores';

export interface CargaToken {
  sub: number;
  ver: number;
}

export function firmarToken(usuarioId: number, versionSesion: number): string {
  return jwt.sign({ sub: usuarioId, ver: versionSesion } satisfies CargaToken, entorno.jwt.secreto, {
    expiresIn: entorno.jwt.expiracion as jwt.SignOptions['expiresIn'],
  });
}

/** Carga el usuario con sus roles y permisos vigentes desde la base de datos. */
export async function cargarUsuarioAutenticado(id: number): Promise<(UsuarioAutenticado & { versionSesion: number; activo: boolean }) | null> {
  const usuario = await consultarUno<any>(
    'SELECT id, correo, nombres, apellidos, activo, version_sesion FROM usuarios WHERE id = ?',
    [id],
  );
  if (!usuario) return null;
  const roles = await consultar<{ codigo: string }>(
    'SELECT r.codigo FROM usuarios_roles ur JOIN roles r ON r.id = ur.rol_id WHERE ur.usuario_id = ?',
    [id],
  );
  const permisos = await consultar<{ codigo: string }>(
    `SELECT DISTINCT p.codigo FROM usuarios_roles ur
       JOIN roles_permisos rp ON rp.rol_id = ur.rol_id
       JOIN permisos p ON p.id = rp.permiso_id
      WHERE ur.usuario_id = ?`,
    [id],
  );
  const trabajador = await consultarUno<{ id: number; area_id: number }>(
    'SELECT id, area_id FROM trabajadores WHERE usuario_id = ? AND activo = 1',
    [id],
  );
  return {
    id: usuario.id,
    correo: usuario.correo,
    nombres: usuario.nombres,
    apellidos: usuario.apellidos,
    roles: roles.map((r) => r.codigo),
    permisos: permisos.map((p) => p.codigo),
    areaId: trabajador?.area_id ?? null,
    trabajadorId: trabajador?.id ?? null,
    versionSesion: usuario.version_sesion,
    activo: !!usuario.activo,
  };
}

/** Exige un token JWT válido, vigente y no revocado por cierre de sesión. */
export async function autenticar(req: Request, _res: Response, next: NextFunction) {
  try {
    const encabezado = req.headers.authorization;
    if (!encabezado || !encabezado.startsWith('Bearer ')) {
      throw new ErrorHttp(401, 'Debe iniciar sesión para continuar');
    }
    let carga: CargaToken;
    try {
      carga = jwt.verify(encabezado.slice(7), entorno.jwt.secreto) as unknown as CargaToken;
    } catch {
      throw new ErrorHttp(401, 'La sesión no es válida o ha expirado');
    }
    const usuario = await cargarUsuarioAutenticado(carga.sub);
    if (!usuario || !usuario.activo || usuario.versionSesion !== carga.ver) {
      throw new ErrorHttp(401, 'La sesión no es válida o ha sido cerrada');
    }
    const { versionSesion: _v, activo: _a, ...datos } = usuario;
    req.usuario = datos;
    next();
  } catch (error) {
    next(error);
  }
}

/** Autoriza si el usuario posee al menos uno de los permisos indicados. */
export function exigirPermiso(...codigos: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const usuario = req.usuario;
    if (!usuario) return next(new ErrorHttp(401, 'Debe iniciar sesión para continuar'));
    if (codigos.some((c) => usuario.permisos.includes(c))) return next();
    next(new ErrorHttp(403, 'No tiene permisos para realizar esta acción'));
  };
}

export function exigirRol(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const usuario = req.usuario;
    if (!usuario) return next(new ErrorHttp(401, 'Debe iniciar sesión para continuar'));
    if (roles.some((r) => usuario.roles.includes(r))) return next();
    next(new ErrorHttp(403, 'Su rol no permite realizar esta acción'));
  };
}

export const esPersonalInterno = (u: UsuarioAutenticado) => !u.roles.every((r) => r === 'ciudadano' || r === 'postulante');
/** Roles cuyo alcance de trámites se limita a su área. */
export const tieneAlcanceDeArea = (u: UsuarioAutenticado) =>
  u.areaId !== null &&
  !u.roles.some((r) => ['administrador_general', 'administrador_municipal', 'personal_administrativo'].includes(r));
