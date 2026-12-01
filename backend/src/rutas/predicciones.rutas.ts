import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/predicciones.controlador';

export const rutasPredicciones = Router();

rutasPredicciones.get('/resumen', exigirPermiso('predicciones.ver'), asincrono(c.resumen));
rutasPredicciones.get('/modelos', exigirPermiso('predicciones.ver'), asincrono(c.modelos));
rutasPredicciones.get('/anomalias', exigirPermiso('predicciones.ver'), asincrono(c.anomalias));
rutasPredicciones.get('/tramite/:id', exigirPermiso('predicciones.ver'), asincrono(c.historialTramite));
rutasPredicciones.post('/ejecutar', exigirPermiso('predicciones.ejecutar'), asincrono(c.ejecutar_));
rutasPredicciones.post('/entrenar', exigirPermiso('predicciones.ejecutar'), asincrono(c.entrenar));
