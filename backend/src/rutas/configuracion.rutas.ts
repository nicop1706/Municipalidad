import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/configuracion.controlador';

export const rutasConfiguracion = Router();
const permiso = exigirPermiso('configuracion.gestionar');

rutasConfiguracion.get('/parametros', permiso, asincrono(c.listarParametros));
rutasConfiguracion.put('/parametros', permiso, asincrono(c.actualizarParametros));
rutasConfiguracion.post('/categorias', permiso, asincrono(c.crearCategoria));
rutasConfiguracion.put('/categorias/:id', permiso, asincrono(c.actualizarCategoria));
