import { Bell, Bot, Briefcase, Building2, CalendarClock, ClipboardList, FileText, Gauge, History, Inbox, Landmark, LucideIcon, PieChart, Search, Settings, ShieldCheck, UserCog, Users, UserSquare2, FileSpreadsheet, Home, PlusCircle, UserCircle } from "lucide-react";

export interface ItemNavegacion { ruta: string; titulo: string; icono: LucideIcon; permisos?: string[]; cualquiera?: string[] }
export interface GrupoNavegacion { titulo: string; items: ItemNavegacion[] }

/** Menú del personal municipal: cada elemento solo aparece si el rol tiene el permiso necesario. */
export const MENU_PERSONAL: GrupoNavegacion[] = [
  { titulo: 'General', items: [{ ruta: '/app/panel', titulo: 'Panel de control', icono: Gauge, permisos: ['panel.ver'] }] },
  { titulo: 'Gestión municipal', items: [
    { ruta: '/app/bandeja', titulo: 'Bandeja priorizada', icono: Inbox, permisos: ['tramites.ver'] },
    { ruta: '/app/tramites', titulo: 'Trámites', icono: ClipboardList, permisos: ['tramites.ver'] },
    { ruta: '/app/ciudadanos', titulo: 'Ciudadanos', icono: Users, permisos: ['ciudadanos.ver'] },
    { ruta: '/app/documentos', titulo: 'Documentos', icono: FileText, permisos: ['documentos.ver'] },
    { ruta: '/app/predicciones', titulo: 'Predicciones y anomalías', icono: Bot, permisos: ['predicciones.ver'] },
    { ruta: '/app/areas', titulo: 'Áreas y personal', icono: Building2, permisos: ['areas.ver'] },
  ] },
  { titulo: 'Selección de personal', items: [
    { ruta: '/app/seleccion', titulo: 'Panel de selección', icono: PieChart, permisos: ['convocatorias.ver'] },
    { ruta: '/app/convocatorias', titulo: 'Convocatorias', icono: Briefcase, permisos: ['convocatorias.ver'] },
    { ruta: '/app/postulantes', titulo: 'Postulantes y currículos', icono: UserSquare2, permisos: ['postulantes.ver'] },
  ] },
  { titulo: 'Administración', items: [
    { ruta: '/app/notificaciones', titulo: 'Notificaciones', icono: Bell, permisos: ['notificaciones.ver'] },
    { ruta: '/app/reportes', titulo: 'Reportes', icono: FileSpreadsheet, permisos: ['reportes.ver'] },
    { ruta: '/app/auditoria', titulo: 'Auditoría', icono: History, permisos: ['auditoria.ver'] },
    { ruta: '/app/configuracion', titulo: 'Configuración', icono: Settings, cualquiera: ['configuracion.gestionar', 'usuarios.gestionar'] },
  ] },
];
export const MENU_CIUDADANO: GrupoNavegacion[] = [
  { titulo: 'Mi portal', items: [
    { ruta: '/portal', titulo: 'Mis trámites', icono: ClipboardList },
    { ruta: '/portal/nuevo', titulo: 'Nuevo trámite', icono: PlusCircle },
    { ruta: '/portal/notificaciones', titulo: 'Notificaciones', icono: Bell },
    { ruta: '/portal/perfil', titulo: 'Mi cuenta', icono: UserCircle },
  ] },
  { titulo: 'Información', items: [
    { ruta: '/portal/transparencia', titulo: 'Transparencia', icono: Landmark },
    { ruta: '/portal/ayuda', titulo: 'Asistente virtual', icono: Bot },
  ] },
];
export const MENU_POSTULANTE: GrupoNavegacion[] = [
  { titulo: 'Mis postulaciones', items: [
    { ruta: '/postulante', titulo: 'Mis postulaciones', icono: Briefcase },
    { ruta: '/postulante/convocatorias', titulo: 'Convocatorias abiertas', icono: CalendarClock },
    { ruta: '/postulante/perfil', titulo: 'Mi cuenta', icono: UserCog },
  ] },
];
export const ICONOS_EXTRA = { Home, Search, ShieldCheck };

export const NOMBRES_RUTA: Record<string, string> = {
  app: 'Inicio', panel: 'Panel de control', bandeja: 'Bandeja priorizada', tramites: 'Trámites', nuevo: 'Nuevo', ciudadanos: 'Ciudadanos',
  documentos: 'Documentos', predicciones: 'Predicciones y anomalías', areas: 'Áreas y personal', seleccion: 'Selección', convocatorias: 'Convocatorias',
  postulantes: 'Postulantes y currículos', postulaciones: 'Postulación', notificaciones: 'Notificaciones', reportes: 'Reportes', auditoria: 'Auditoría',
  configuracion: 'Configuración', perfil: 'Mi cuenta', portal: 'Mi portal', postulante: 'Mis postulaciones', transparencia: 'Transparencia', ayuda: 'Asistente virtual',
};
