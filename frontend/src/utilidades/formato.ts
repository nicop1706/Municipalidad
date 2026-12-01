export const ETIQUETAS_ESTADO: Record<string, string> = {
  registrado: 'Registrado', pendiente_revision: 'Pendiente de revisión', en_evaluacion: 'En evaluación', observado: 'Observado',
  pendiente_subsanacion: 'Pendiente de subsanación', aprobado: 'Aprobado', rechazado: 'Rechazado', finalizado: 'Finalizado',
  postulado: 'Postulado', en_revision: 'En revisión', preseleccionado: 'Preseleccionado', entrevista: 'En entrevista',
  seleccionado: 'Seleccionado', no_seleccionado: 'No seleccionado', borrador: 'Borrador', publicada: 'Publicada', cerrada: 'Cerrada',
};
export const ETIQUETAS_PRIORIDAD: Record<string, string> = { baja: 'Baja', media: 'Media', alta: 'Alta', critica: 'Crítica' };
export const ETIQUETAS_ROL: Record<string, string> = {
  administrador_general: 'Administrador general', administrador_municipal: 'Administrador municipal', jefe_area: 'Jefe de área',
  personal_administrativo: 'Personal administrativo', especialista_tramites: 'Especialista de trámites', responsable_rrhh: 'Responsable de RR. HH.',
  evaluador_curriculos: 'Evaluador de currículos', ciudadano: 'Ciudadano', postulante: 'Postulante',
};
export const TIPOS_DOCUMENTO = ['sin_clasificar', 'solicitud', 'identidad', 'recibo_pago', 'plano', 'contrato', 'constancia', 'informe', 'carta', 'otro'];

export const etiqueta = (m: Record<string, string>, v?: string | null) => (v ? m[v] ?? v.replace(/_/g, ' ') : '—');
const ACENTOS: Record<string, string> = { sesion: 'sesión', parametros: 'parámetros', tramites: 'trámites', tramite: 'trámite', categorias: 'categorías', configuracion: 'configuración', notificacion: 'notificación', notificaciones: 'notificaciones', asignacion: 'asignación', evaluacion: 'evaluación', revision: 'revisión', postulacion: 'postulación', contrasena: 'contraseña', curriculos: 'currículos', curriculo: 'currículo', area: 'área', areas: 'áreas', auditoria: 'auditoría' };
export const humanizar = (v?: string | null) => {
  if (!v) return '—';
  const t = v.replace(/_/g, ' ').split(' ').map((p) => ACENTOS[p] ?? p).join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function fechaCorta(v?: string | null): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
}
export function fechaHora(v?: string | null): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' });
}
export const porcentaje = (v?: number | null, decimales = 0) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(decimales)}%`);
export const numero = (v?: number | null, decimales = 1) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('es-PE', { maximumFractionDigits: decimales }));
export function tamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
export const claseEstado = (e: string): string => ({
  registrado: 'bg-institucional-100 text-institucional-700', pendiente_revision: 'bg-[#fbf0c9] text-[#7a5a05]', en_evaluacion: 'bg-[#d6eef5] text-[#0f5f7a]',
  observado: 'bg-orange-100 text-orange-800', pendiente_subsanacion: 'bg-orange-100 text-orange-800', aprobado: 'bg-green-100 text-green-800',
  rechazado: 'bg-red-100 text-red-800', finalizado: 'bg-emerald-100 text-emerald-800', postulado: 'bg-institucional-100 text-institucional-700',
  en_revision: 'bg-[#fbf0c9] text-[#7a5a05]', preseleccionado: 'bg-green-100 text-green-800', entrevista: 'bg-[#d6eef5] text-[#0f5f7a]',
  seleccionado: 'bg-emerald-100 text-emerald-800', no_seleccionado: 'bg-red-100 text-red-800', borrador: 'bg-gray-100 text-gray-700',
  publicada: 'bg-green-100 text-green-800', cerrada: 'bg-gray-200 text-gray-700',
}[e] ?? 'bg-gray-100 text-gray-700');
export const clasePrioridad = (p: string): string => ({ baja: 'bg-gray-100 text-gray-700', media: 'bg-[#d6eef5] text-[#0f5f7a]', alta: 'bg-[#fbf0c9] text-[#7a5a05]', critica: 'bg-[#fde2e0] text-[#a3271b]' }[p] ?? 'bg-gray-100 text-gray-700');
export const tiene = (permisos: string[] | undefined, ...requeridos: string[]) => !!permisos && requeridos.every((p) => permisos.includes(p));
