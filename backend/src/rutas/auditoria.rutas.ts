import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/auditoria.controlador';

export const rutasAuditoria = Router();

rutasAuditoria.get('/', exigirPermiso('auditoria.ver'), asincrono(c.listar));
rutasAuditoria.get('/filtros', exigirPermiso('auditoria.ver'), asincrono(c.filtros));
