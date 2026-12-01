import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/convocatorias.controlador';

export const rutasConvocatorias = Router();

rutasConvocatorias.get('/', exigirPermiso('convocatorias.ver'), asincrono(c.listar));
rutasConvocatorias.post('/', exigirPermiso('convocatorias.gestionar'), asincrono(c.crear));
rutasConvocatorias.get('/:id', exigirPermiso('convocatorias.ver'), asincrono(c.obtener));
rutasConvocatorias.put('/:id', exigirPermiso('convocatorias.gestionar'), asincrono(c.actualizar));
rutasConvocatorias.post('/:id/publicar', exigirPermiso('convocatorias.gestionar'), asincrono(c.publicar));
rutasConvocatorias.post('/:id/cerrar', exigirPermiso('convocatorias.gestionar'), asincrono(c.cerrar));
rutasConvocatorias.get('/:id/postulaciones', exigirPermiso('postulantes.ver'), asincrono(c.listarPostulaciones));
