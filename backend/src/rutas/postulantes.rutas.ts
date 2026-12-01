import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import { subidaEnMemoria } from '../utilidades/archivos';
import * as c from '../controladores/postulantes.controlador';

export const rutasPostulantes = Router();

rutasPostulantes.get('/', exigirPermiso('postulantes.ver'), asincrono(c.listar));
rutasPostulantes.post('/', exigirPermiso('postulantes.gestionar'), asincrono(c.crear));
rutasPostulantes.post('/curriculos', exigirPermiso('postulantes.gestionar'), subidaEnMemoria.single('archivo'), asincrono(c.cargarCurriculo));
rutasPostulantes.get('/curriculos/:id', exigirPermiso('postulantes.ver'), asincrono(c.datosCurriculo));
rutasPostulantes.get('/curriculos/:id/archivo', exigirPermiso('postulantes.ver'), asincrono(c.archivoCurriculo));
rutasPostulantes.post('/curriculos/:id/reprocesar', exigirPermiso('postulantes.gestionar'), asincrono(c.reprocesar));
rutasPostulantes.get('/:id', exigirPermiso('postulantes.ver'), asincrono(c.obtener));
