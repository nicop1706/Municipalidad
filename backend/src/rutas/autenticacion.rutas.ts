import { Router } from 'express';
import { asincrono } from '../middleware/errores';
import { autenticar } from '../middleware/autenticacion';
import { limitadorAutenticacion } from '../middleware/limitadores';
import * as c from '../controladores/autenticacion.controlador';

export const rutasAutenticacion = Router();

rutasAutenticacion.post('/iniciar-sesion', limitadorAutenticacion, asincrono(c.iniciarSesion));
rutasAutenticacion.post('/registro-ciudadano', limitadorAutenticacion, asincrono(c.registrarCiudadano));
rutasAutenticacion.post('/registro-postulante', limitadorAutenticacion, asincrono(c.registrarPostulante));
rutasAutenticacion.post('/recuperar-contrasena', limitadorAutenticacion, asincrono(c.recuperar));
rutasAutenticacion.post('/restablecer-contrasena', limitadorAutenticacion, asincrono(c.restablecer));
rutasAutenticacion.get('/perfil', asincrono(autenticar), asincrono(c.perfil));
rutasAutenticacion.post('/cerrar-sesion', asincrono(autenticar), asincrono(c.cerrarSesion));
rutasAutenticacion.post('/cambiar-contrasena', asincrono(autenticar), asincrono(c.cambiarContrasena));
