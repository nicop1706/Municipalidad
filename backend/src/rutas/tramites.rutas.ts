import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/tramites.controlador';

export const rutasTramites = Router();

rutasTramites.get('/categorias', exigirPermiso('tramites.ver', 'tramites.crear', 'configuracion.gestionar'), asincrono(c.listarCategorias));
rutasTramites.get('/priorizados', exigirPermiso('tramites.ver'), asincrono(c.bandejaPriorizada));
rutasTramites.get('/', exigirPermiso('tramites.ver'), asincrono(c.listar));
rutasTramites.post('/', exigirPermiso('tramites.crear'), asincrono(c.crear));
rutasTramites.get('/:id', exigirPermiso('tramites.ver'), asincrono(c.obtener));
rutasTramites.put('/:id', exigirPermiso('tramites.editar'), asincrono(c.actualizar));
rutasTramites.post('/:id/estado', exigirPermiso('tramites.editar'), asincrono(c.cambiarEstadoControlador));
rutasTramites.post('/:id/anular', exigirPermiso('tramites.anular'), asincrono(c.anular));
rutasTramites.post('/:id/asignar', exigirPermiso('tramites.asignar'), asincrono(c.asignar));
rutasTramites.post('/:id/derivar', exigirPermiso('tramites.asignar'), asincrono(c.derivar));
rutasTramites.put('/:id/prioridad', exigirPermiso('tramites.priorizar'), asincrono(c.cambiarPrioridad));
