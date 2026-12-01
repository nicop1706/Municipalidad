import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/usuarios.controlador';

export const rutasUsuarios = Router();
const permiso = exigirPermiso('usuarios.gestionar');

rutasUsuarios.get('/', permiso, asincrono(c.listar));
rutasUsuarios.post('/', permiso, asincrono(c.crear));
rutasUsuarios.get('/roles', permiso, asincrono(c.listarRoles));
rutasUsuarios.put('/roles/:id/permisos', permiso, asincrono(c.actualizarPermisosRol));
rutasUsuarios.put('/:id', permiso, asincrono(c.actualizar));
rutasUsuarios.post('/:id/restablecer-contrasena', permiso, asincrono(c.restablecerContrasena));
rutasUsuarios.post('/:id/desbloquear', permiso, asincrono(c.desbloquear));
