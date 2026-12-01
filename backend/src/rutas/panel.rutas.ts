import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/panel.controlador';

export const rutasPanel = Router();

rutasPanel.get('/resumen', exigirPermiso('panel.ver'), asincrono(c.resumen));
rutasPanel.get('/calendario', exigirPermiso('panel.ver'), asincrono(c.calendario));
