import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/ciudadanos.controlador';

export const rutasCiudadanos = Router();

rutasCiudadanos.get('/', exigirPermiso('ciudadanos.ver'), asincrono(c.listar));
rutasCiudadanos.get('/documento/:numero', exigirPermiso('ciudadanos.ver'), asincrono(c.buscarPorDocumento));
rutasCiudadanos.get('/:id', exigirPermiso('ciudadanos.ver'), asincrono(c.obtener));
rutasCiudadanos.post('/', exigirPermiso('ciudadanos.gestionar'), asincrono(c.crear));
rutasCiudadanos.put('/:id', exigirPermiso('ciudadanos.gestionar'), asincrono(c.actualizar));
