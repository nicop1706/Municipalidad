import { Router } from 'express';

export interface Montaje {
  prefijo: string;
  router: Router;
  etiqueta: string;
  publico?: boolean;
}

/** Resúmenes en español de las acciones. Los endpoints sin entrada explícita reciben un resumen derivado de su ruta. */
const RESUMENES: Record<string, string> = {
  'POST /api/autenticacion/iniciar-sesion': 'Iniciar sesión (bloqueo temporal tras intentos fallidos)',
  'POST /api/autenticacion/registro-ciudadano': 'Registrar una cuenta de ciudadano',
  'POST /api/autenticacion/registro-postulante': 'Registrar una cuenta de postulante',
  'POST /api/autenticacion/recuperar-contrasena': 'Solicitar recuperación de contraseña',
  'POST /api/autenticacion/restablecer-contrasena': 'Restablecer contraseña con el token recibido',
  'GET /api/autenticacion/perfil': 'Obtener el usuario autenticado con sus permisos',
  'POST /api/autenticacion/cerrar-sesion': 'Cerrar sesión e invalidar el token',
  'POST /api/autenticacion/cambiar-contrasena': 'Cambiar la contraseña propia',
  'GET /api/publico/seguimiento/{codigo}': 'Consultar un trámite con código de seguimiento y documento (parámetro "documento")',
  'GET /api/publico/indicadores': 'Indicadores públicos agregados (sin datos personales)',
  'POST /api/publico/chatbot': 'Asistente de orientación ciudadana basado en reglas',
  'GET /api/tramites/priorizados': 'Bandeja de solicitudes priorizadas',
  'POST /api/tramites/{id}/estado': 'Cambiar el estado del trámite (valida transiciones)',
  'POST /api/tramites/{id}/anular': 'Anular un trámite con motivo',
  'POST /api/tramites/{id}/asignar': 'Asignar el trámite a un trabajador del área',
  'POST /api/tramites/{id}/derivar': 'Derivar el trámite a otra área',
  'PUT /api/tramites/{id}/prioridad': 'Modificar la prioridad con justificación obligatoria',
  'POST /api/predicciones/ejecutar': 'Ejecutar predicciones para trámites seleccionados o todos los abiertos',
  'POST /api/predicciones/entrenar': 'Entrenar los modelos de ML de trámites',
  'GET /api/seleccion/convocatorias/{id}/resultados': 'Resultados de coincidencia por convocatoria (no es probabilidad de contratación)',
  'POST /api/seleccion/convocatorias/{id}/analizar': 'Analizar todos los currículos de la convocatoria',
  'PUT /api/seleccion/postulaciones/{id}/estado': 'Cambiar el estado de una postulación (decisión humana)',
  'GET /api/reportes/{tipo}': 'Generar reporte (formato=json|pdf|xlsx)',
  'POST /api/documentos': 'Subir documento PDF/PNG/JPG (multipart, campo "archivo")',
  'POST /api/postulantes/curriculos': 'Cargar currículo PDF/DOCX (multipart, campo "archivo")',
  'GET /api/salud': 'Estado del backend, la base de datos y el motor de ML',
};

const VERBOS: Record<string, string> = { GET: 'Consultar', POST: 'Ejecutar', PUT: 'Actualizar', DELETE: 'Eliminar', PATCH: 'Modificar' };

function resumenPorDefecto(metodo: string, ruta: string, etiqueta: string): string {
  const segmentos = ruta.split('/').filter(Boolean).slice(2);
  const ultimo = segmentos[segmentos.length - 1] ?? '';
  const esParametro = ultimo.startsWith('{');
  if (metodo === 'GET') return esParametro ? `Obtener detalle - ${etiqueta}` : `Listar/consultar ${ultimo.replace(/-/g, ' ') || etiqueta.toLowerCase()}`;
  if (metodo === 'POST' && !segmentos.length) return `Crear registro - ${etiqueta}`;
  if (metodo === 'POST' && segmentos.length === 1) return `Crear ${ultimo.replace(/-/g, ' ')}`;
  return `${VERBOS[metodo] ?? metodo}: ${ultimo.replace(/-/g, ' ')} (${etiqueta})`;
}

interface RutaDescubierta { metodo: string; ruta: string }

/** Recorre la pila del router de Express para descubrir todas las rutas realmente registradas. */
function descubrirRutas(router: Router, prefijo: string): RutaDescubierta[] {
  const encontradas: RutaDescubierta[] = [];
  const pila = ((router as any).stack ?? []) as any[];
  for (const capa of pila) {
    if (capa.route) {
      for (const metodo of Object.keys(capa.route.methods)) {
        encontradas.push({ metodo: metodo.toUpperCase(), ruta: (prefijo + (capa.route.path === '/' ? '' : capa.route.path)).replace(/:([A-Za-z_]+)/g, '{$1}') });
      }
    }
  }
  return encontradas;
}

export function listarEndpoints(montajes: Montaje[]) {
  return montajes.flatMap((m) => descubrirRutas(m.router, m.prefijo).map((r) => ({ ...r, etiqueta: m.etiqueta, publico: !!m.publico })));
}

export function construirEspecificacion(montajes: Montaje[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  const agregar = (metodo: string, ruta: string, etiqueta: string, publico: boolean) => {
    const parametros = [...ruta.matchAll(/\{([A-Za-z_]+)\}/g)].map((p) => ({ name: p[1], in: 'path', required: true, schema: { type: p[1] === 'codigo' || p[1] === 'tipo' || p[1] === 'numero' ? 'string' : 'integer' } }));
    const clave = `${metodo} ${ruta}`;
    (paths[ruta] ??= {})[metodo.toLowerCase()] = {
      tags: [etiqueta],
      summary: RESUMENES[clave] ?? resumenPorDefecto(metodo, ruta, etiqueta),
      parameters: parametros,
      ...(['POST', 'PUT', 'PATCH'].includes(metodo) ? { requestBody: { content: { 'application/json': { schema: { type: 'object' } }, 'multipart/form-data': { schema: { type: 'object' } } } } } : {}),
      ...(publico ? {} : { security: [{ tokenJwt: [] }] }),
      responses: { '200': { description: 'Operación exitosa' }, '400': { description: 'Datos inválidos' }, '401': { description: 'No autenticado' }, '403': { description: 'Sin permisos' }, '404': { description: 'No encontrado' } },
    };
  };
  agregar('GET', '/api/salud', 'Sistema', true);
  for (const m of montajes) {
    const esAutenticacion = m.prefijo === '/api/autenticacion';
    for (const r of descubrirRutas(m.router, m.prefijo)) {
      const sinSesion = !!m.publico || (esAutenticacion && !['/api/autenticacion/perfil', '/api/autenticacion/cerrar-sesion', '/api/autenticacion/cambiar-contrasena'].includes(r.ruta));
      agregar(r.metodo, r.ruta, m.etiqueta, sinSesion);
    }
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'Municipalidad de Yau - API REST',
      version: '1.0.0',
      description: 'Sistema inteligente de gestión documental, trámites administrativos y selección de currículos mediante Machine Learning. Los resultados de ML son de apoyo y no sustituyen decisiones humanas.',
    },
    servers: [{ url: '/' }],
    components: { securitySchemes: { tokenJwt: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    paths,
  };
}
