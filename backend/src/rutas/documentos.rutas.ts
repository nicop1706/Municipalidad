import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import { subidaEnMemoria } from '../utilidades/archivos';
import * as c from '../controladores/documentos.controlador';

export const rutasDocumentos = Router();

rutasDocumentos.get('/', exigirPermiso('documentos.ver'), asincrono(c.listar));
rutasDocumentos.post('/', exigirPermiso('documentos.subir'), subidaEnMemoria.single('archivo'), asincrono(c.subir));
rutasDocumentos.get('/:id', exigirPermiso('documentos.ver'), asincrono(c.obtenerDetalle));
rutasDocumentos.get('/:id/archivo', exigirPermiso('documentos.ver'), asincrono(c.obtenerArchivo));
rutasDocumentos.put('/:id/observar', exigirPermiso('tramites.editar'), asincrono(c.observar));
rutasDocumentos.put('/:id/levantar-observacion', exigirPermiso('tramites.editar'), asincrono(c.levantarObservacion));
rutasDocumentos.put('/:id/clasificar', exigirPermiso('documentos.subir'), asincrono(c.clasificar));
