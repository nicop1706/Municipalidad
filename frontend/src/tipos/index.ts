export interface UsuarioSesion {
  id: number; correo: string; nombres: string; apellidos: string;
  roles: string[]; permisos: string[]; areaId: number | null; trabajadorId: number | null;
}
export interface Pagina<T> { total: number; pagina: number; limite: number; datos: T[] }
export interface Tramite {
  id: number; codigo: string; asunto: string; estado: string; prioridad: string; prioridad_manual: number;
  complejidad: number; fecha_registro: string; fecha_limite: string; fecha_finalizacion: string | null;
  ciudadano_id: number; ciudadano: string; categoria: string; area_id: number; area: string; responsable: string | null;
  dias_transcurridos: number; dias_restantes: number; dias_estimados: number | null;
  riesgo_retraso: number | null; prioridad_sugerida: string | null; es_anomalia: number | null; es_sintetico: number;
}
export interface Categoria { id: number; nombre: string; descripcion: string | null; plazo_dias: number; complejidad_base: number; documentos_requeridos: number; activa: number; area_id: number; area: string }
export interface Area { id: number; nombre: string; sigla: string; descripcion: string | null; capacidad_diaria: number; activa: number; jefe: string | null; trabajadores: number }
export interface ErrorApi { error: string; detalles?: { campo: string; mensaje: string }[] }
