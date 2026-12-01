import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import * as c from '../controladores/seleccion.controlador';

export const rutasSeleccion = Router();

rutasSeleccion.get('/panel', exigirPermiso('convocatorias.ver'), asincrono(c.panel));
rutasSeleccion.get('/convocatorias/:id/resultados', exigirPermiso('postulantes.ver'), asincrono(c.resultados));
rutasSeleccion.get('/convocatorias/:id/similitud', exigirPermiso('postulantes.ver'), asincrono(c.similitud));
rutasSeleccion.post('/convocatorias/:id/analizar', exigirPermiso('seleccion.evaluar'), asincrono(c.analizarTodos));
rutasSeleccion.get('/postulaciones/:id', exigirPermiso('postulantes.ver'), asincrono(c.detallePostulacion));
rutasSeleccion.post('/postulaciones/:id/analizar', exigirPermiso('seleccion.evaluar'), asincrono(c.analizarUno));
rutasSeleccion.post('/postulaciones/:id/evaluaciones', exigirPermiso('seleccion.evaluar'), asincrono(c.registrarEvaluacion));
rutasSeleccion.post('/postulaciones/:id/entrevistas', exigirPermiso('seleccion.decidir'), asincrono(c.programarEntrevista));
rutasSeleccion.put('/postulaciones/:id/estado', exigirPermiso('seleccion.decidir'), asincrono(c.cambiarEstado));
rutasSeleccion.put('/entrevistas/:id/resultado', exigirPermiso('seleccion.decidir'), asincrono(c.resultadoEntrevista));
