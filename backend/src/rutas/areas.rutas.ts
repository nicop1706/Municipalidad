import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/areas.controlador';

export const rutasAreas = Router();

rutasAreas.get('/', exigirPermiso('areas.ver', 'tramites.ver', 'configuracion.gestionar'), asincrono(c.listarAreas));
rutasAreas.get('/carga-laboral', exigirPermiso('areas.ver'), asincrono(c.cargaLaboral));
rutasAreas.get('/asignaciones', exigirPermiso('areas.ver'), asincrono(c.historialAsignaciones));
rutasAreas.get('/trabajadores', exigirPermiso('areas.ver', 'tramites.asignar'), asincrono(c.listarTrabajadores));
rutasAreas.post('/trabajadores', exigirPermiso('areas.gestionar'), asincrono(c.crearTrabajador));
rutasAreas.put('/trabajadores/:id', exigirPermiso('areas.gestionar'), asincrono(c.actualizarTrabajador));
rutasAreas.post('/', exigirPermiso('areas.gestionar'), asincrono(c.crearArea));
rutasAreas.put('/:id', exigirPermiso('areas.gestionar'), asincrono(c.actualizarArea));
rutasAreas.post('/:id/distribuir', exigirPermiso('tramites.asignar'), asincrono(c.distribuir));
