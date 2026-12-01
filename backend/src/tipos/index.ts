export interface UsuarioAutenticado {
  id: number;
  correo: string;
  nombres: string;
  apellidos: string;
  roles: string[];
  permisos: string[];
  areaId: number | null;
  trabajadorId: number | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
    }
  }
}

export const ESTADOS_TRAMITE = [
  'registrado',
  'pendiente_revision',
  'en_evaluacion',
  'observado',
  'pendiente_subsanacion',
  'aprobado',
  'rechazado',
  'finalizado',
] as const;
export type EstadoTramite = (typeof ESTADOS_TRAMITE)[number];

export const PRIORIDADES = ['baja', 'media', 'alta', 'critica'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export const ESTADOS_POSTULACION = [
  'postulado',
  'en_revision',
  'en_evaluacion',
  'preseleccionado',
  'entrevista',
  'seleccionado',
  'no_seleccionado',
] as const;
export type EstadoPostulacion = (typeof ESTADOS_POSTULACION)[number];

export const ESTADOS_ABIERTOS: EstadoTramite[] = [
  'registrado',
  'pendiente_revision',
  'en_evaluacion',
  'observado',
  'pendiente_subsanacion',
  'aprobado',
  'rechazado',
];
