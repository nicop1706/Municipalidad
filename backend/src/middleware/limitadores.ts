import rateLimit from 'express-rate-limit';
import { entorno } from '../configuracion/entorno';

const mensaje = { error: 'Demasiadas solicitudes. Espere unos minutos e intente nuevamente' };

export const limitadorGeneral = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: entorno.seguridad.limiteGeneral,
  standardHeaders: true,
  legacyHeaders: false,
  message: mensaje,
});

export const limitadorAutenticacion = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: entorno.seguridad.limiteLogin,
  standardHeaders: true,
  legacyHeaders: false,
  message: mensaje,
});

export const limitadorPublico = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: mensaje,
});
