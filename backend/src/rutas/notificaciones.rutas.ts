import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/notificaciones.controlador';

export const rutasNotificaciones = Router();

rutasNotificaciones.get('/', exigirPermiso('notificaciones.ver'), asincrono(c.listar));
rutasNotificaciones.get('/contador', exigirPermiso('notificaciones.ver'), asincrono(c.contar));
rutasNotificaciones.post('/marcar-todas', exigirPermiso('notificaciones.ver'), asincrono(c.marcarTodas));
rutasNotificaciones.get('/registro-envios', exigirPermiso('configuracion.gestionar'), asincrono(c.registroEnvios));
rutasNotificaciones.post('/ejecutar-revision', exigirPermiso('configuracion.gestionar'), asincrono(c.ejecutarRevision));
rutasNotificaciones.post('/:id/leida', exigirPermiso('notificaciones.ver'), asincrono(c.marcarLeida));
