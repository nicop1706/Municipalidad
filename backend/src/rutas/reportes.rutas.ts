import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/reportes.controlador';

export const rutasReportes = Router();

rutasReportes.get('/', exigirPermiso('reportes.ver'), asincrono(c.catalogo));
rutasReportes.get('/:tipo', exigirPermiso('reportes.ver'), asincrono(c.generar));
