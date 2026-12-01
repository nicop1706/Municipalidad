import { Request } from 'express';
import { ejecutar } from '../configuracion/base_datos';

const CAMPOS_SENSIBLES = ['contrasena', 'contrasena_hash', 'token', 'contrasena_nueva', 'contrasena_actual'];

function limpiar(valor: unknown): unknown {
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    const copia: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      copia[k] = CAMPOS_SENSIBLES.includes(k) ? '[protegido]' : limpiar(v);
    }
    return copia;
  }
  return valor;
}

interface EventoAuditoria {
  req?: Request;
  usuarioId?: number | null;
  usuarioCorreo?: string | null;
  accion: string;
  entidad: string;
  entidadId?: string | number | null;
  cambios?: unknown;
}

/** Registra una acción en la auditoría. Un fallo de auditoría nunca interrumpe la operación principal. */
export async function registrarAuditoria(evento: EventoAuditoria): Promise<void> {
  try {
    const usuario = evento.req?.usuario;
    await ejecutar(
      `INSERT INTO auditoria (usuario_id, usuario_correo, accion, entidad, entidad_id, cambios, direccion_ip)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        evento.usuarioId ?? usuario?.id ?? null,
        evento.usuarioCorreo ?? usuario?.correo ?? null,
        evento.accion,
        evento.entidad,
        evento.entidadId !== undefined && evento.entidadId !== null ? String(evento.entidadId) : null,
        evento.cambios !== undefined ? JSON.stringify(limpiar(evento.cambios)) : null,
        evento.req?.ip ?? null,
      ],
    );
  } catch (error) {
    console.error('[auditoría] no se pudo registrar el evento', error);
  }
}
