import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { limitadorPublico } from '../middleware/limitadores';
import * as c from '../controladores/publico.controlador';
import { institucional } from '../controladores/configuracion.controlador';

export const rutasPublico = Router();
rutasPublico.use(limitadorPublico);

rutasPublico.get('/institucional', asincrono(institucional));
rutasPublico.get('/indicadores', asincrono(c.indicadores));
rutasPublico.get('/categorias', asincrono(c.categorias));
rutasPublico.get('/convocatorias', asincrono(c.convocatoriasAbiertas));
rutasPublico.get('/seguimiento/:codigo', asincrono(c.seguimiento));
rutasPublico.post('/chatbot', asincrono(c.chatbot));
