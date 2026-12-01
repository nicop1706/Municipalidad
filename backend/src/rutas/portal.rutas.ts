import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { exigirPermiso } from '../middleware/autenticacion';
import { subidaEnMemoria } from '../utilidades/archivos';
import * as c from '../controladores/portal.controlador';

export const rutasPortalCiudadano = Router();
const permisoCiudadano = exigirPermiso('portal.ciudadano');

rutasPortalCiudadano.get('/perfil', permisoCiudadano, asincrono(c.perfil));
rutasPortalCiudadano.get('/tramites', permisoCiudadano, asincrono(c.misTramites));
rutasPortalCiudadano.post('/tramites', permisoCiudadano, asincrono(c.presentarTramite));
rutasPortalCiudadano.get('/tramites/:id', permisoCiudadano, asincrono(c.detalleTramite));
rutasPortalCiudadano.post('/tramites/:id/documentos', permisoCiudadano, subidaEnMemoria.single('archivo'), asincrono(c.adjuntarDocumento));
rutasPortalCiudadano.post('/tramites/:id/subsanar', permisoCiudadano, subidaEnMemoria.single('archivo'), asincrono(c.subsanar));
rutasPortalCiudadano.get('/tramites/:id/constancia', permisoCiudadano, asincrono(c.constancia));
rutasPortalCiudadano.post('/tramites/:id/satisfaccion', permisoCiudadano, asincrono(c.calificar));
rutasPortalCiudadano.get('/documentos/:id/archivo', permisoCiudadano, asincrono(c.archivoDocumento));

export const rutasPortalPostulante = Router();
const permisoPostulante = exigirPermiso('portal.postulante');

rutasPortalPostulante.get('/postulaciones', permisoPostulante, asincrono(c.misPostulaciones));
rutasPortalPostulante.post('/postulaciones', permisoPostulante, subidaEnMemoria.single('archivo'), asincrono(c.postular));
rutasPortalPostulante.get('/postulaciones/:id/historial', permisoPostulante, asincrono(c.historialPostulacion));
