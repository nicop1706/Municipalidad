import cors from 'cors';
import express, { Express, Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { entorno } from './configuracion/entorno';
import { verificarConexion } from './configuracion/base_datos';
import { construirEspecificacion, Montaje } from './configuracion/swagger';
import { autenticar } from './middleware/autenticacion';
import { asincrono, manejarErrores, rutaNoEncontrada } from './middleware/errores';
import { limitadorGeneral } from './middleware/limitadores';
import { ml } from './servicios/ml.cliente';
import { rutasAutenticacion } from './rutas/autenticacion.rutas';
import { rutasPublico } from './rutas/publico.rutas';
import { rutasUsuarios } from './rutas/usuarios.rutas';
import { rutasCiudadanos } from './rutas/ciudadanos.rutas';
import { rutasTramites } from './rutas/tramites.rutas';
import { rutasDocumentos } from './rutas/documentos.rutas';
import { rutasPredicciones } from './rutas/predicciones.rutas';
import { rutasNotificaciones } from './rutas/notificaciones.rutas';
import { rutasAreas } from './rutas/areas.rutas';
import { rutasConvocatorias } from './rutas/convocatorias.rutas';
import { rutasPostulantes } from './rutas/postulantes.rutas';
import { rutasSeleccion } from './rutas/seleccion.rutas';
import { rutasPanel } from './rutas/panel.rutas';
import { rutasReportes } from './rutas/reportes.rutas';
import { rutasConfiguracion } from './rutas/configuracion.rutas';
import { rutasAuditoria } from './rutas/auditoria.rutas';
import { rutasPortalCiudadano, rutasPortalPostulante } from './rutas/portal.rutas';

/** Rutas públicas (sin sesión). */
const montajesPublicos: Montaje[] = [
  { prefijo: '/api/autenticacion', router: rutasAutenticacion, etiqueta: 'Autenticación', publico: false },
  { prefijo: '/api/publico', router: rutasPublico, etiqueta: 'Público y transparencia', publico: true },
];

/** Rutas protegidas: requieren sesión y se autorizan por permisos dentro de cada router. */
const montajesProtegidos: Montaje[] = [
  { prefijo: '/api/panel', router: rutasPanel, etiqueta: 'Panel' },
  { prefijo: '/api/usuarios', router: rutasUsuarios, etiqueta: 'Usuarios y roles' },
  { prefijo: '/api/ciudadanos', router: rutasCiudadanos, etiqueta: 'Ciudadanos' },
  { prefijo: '/api/tramites', router: rutasTramites, etiqueta: 'Trámites' },
  { prefijo: '/api/documentos', router: rutasDocumentos, etiqueta: 'Documentos' },
  { prefijo: '/api/predicciones', router: rutasPredicciones, etiqueta: 'Machine Learning de trámites' },
  { prefijo: '/api/notificaciones', router: rutasNotificaciones, etiqueta: 'Notificaciones' },
  { prefijo: '/api/areas', router: rutasAreas, etiqueta: 'Áreas y personal' },
  { prefijo: '/api/convocatorias', router: rutasConvocatorias, etiqueta: 'Convocatorias' },
  { prefijo: '/api/postulantes', router: rutasPostulantes, etiqueta: 'Postulantes y currículos' },
  { prefijo: '/api/seleccion', router: rutasSeleccion, etiqueta: 'Selección inteligente' },
  { prefijo: '/api/reportes', router: rutasReportes, etiqueta: 'Reportes' },
  { prefijo: '/api/configuracion', router: rutasConfiguracion, etiqueta: 'Configuración' },
  { prefijo: '/api/auditoria', router: rutasAuditoria, etiqueta: 'Auditoría' },
  { prefijo: '/api/portal', router: rutasPortalCiudadano, etiqueta: 'Portal ciudadano' },
  { prefijo: '/api/portal-postulante', router: rutasPortalPostulante, etiqueta: 'Portal del postulante' },
];

export function crearAplicacion(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://cdn.jsdelivr.net'],
          imgSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(
    cors({
      origin: (origen, devolver) => {
        if (!origen || entorno.frontend.origenesPermitidos.includes(origen)) return devolver(null, true);
        devolver(null, false); // sin cabeceras CORS: el navegador bloquea la lectura desde orígenes no autorizados
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', limitadorGeneral);

  app.get('/api/salud', asincrono(async (_req, res) => {
    const bd = await verificarConexion();
    let motor: 'disponible' | 'no_disponible' = 'no_disponible';
    try { await ml.estado(); motor = 'disponible'; } catch { /* el motor es opcional para la salud del backend */ }
    res.status(bd ? 200 : 503).json({ estado: bd ? 'operativo' : 'degradado', base_datos: bd ? 'conectada' : 'sin_conexion', motor_ml: motor, hora: new Date().toISOString() });
  }));

  const especificacion = construirEspecificacion([...montajesPublicos, ...montajesProtegidos]);
  app.get('/api/documentacion.json', (_req, res) => res.json(especificacion));
  app.use('/api/documentacion', swaggerUi.serve, swaggerUi.setup(especificacion, { customSiteTitle: 'Municipalidad de Yau - API' }));

  for (const m of montajesPublicos) app.use(m.prefijo, m.router);

  const protegidas = Router();
  protegidas.use(asincrono(autenticar as any));
  for (const m of montajesProtegidos) protegidas.use(m.prefijo.replace('/api', ''), m.router);
  app.use('/api', protegidas);

  app.use(rutaNoEncontrada);
  app.use(manejarErrores);
  return app;
}
