import nodemailer from 'nodemailer';
import { entorno } from '../configuracion/entorno';
import { consultarUno } from '../configuracion/base_datos';

export interface ResultadoCorreo {
  estado: 'enviado' | 'fallido' | 'omitido';
  detalle: string;
}

let transporte: nodemailer.Transporter | null = null;

function obtenerTransporte() {
  if (!transporte && entorno.correo.servidor) {
    transporte = nodemailer.createTransport({
      host: entorno.correo.servidor,
      port: entorno.correo.puerto,
      secure: entorno.correo.puerto === 465,
      auth: entorno.correo.usuario ? { user: entorno.correo.usuario, pass: entorno.correo.contrasena } : undefined,
    });
  }
  return transporte;
}

async function correoActivo(): Promise<boolean> {
  const fila = await consultarUno<{ valor: string }>("SELECT valor FROM configuracion WHERE clave = 'notificaciones.correo_activo'");
  return fila?.valor === 'true';
}

/** Envía un correo. Devuelve el resultado en lugar de lanzar errores para poder registrarlo. */
export async function enviarCorreo(destino: string | null | undefined, asunto: string, texto: string): Promise<ResultadoCorreo> {
  if (!destino) return { estado: 'omitido', detalle: 'El destinatario no tiene correo registrado' };
  if (!(await correoActivo())) return { estado: 'omitido', detalle: 'El envío de correos está desactivado en la configuración' };
  const t = obtenerTransporte();
  if (!t) return { estado: 'omitido', detalle: 'No se configuró un servidor SMTP' };
  try {
    const info = await t.sendMail({ from: entorno.correo.remitente, to: destino, subject: asunto, text: texto });
    return { estado: 'enviado', detalle: `Aceptado por el servidor SMTP (${info.messageId ?? 'sin id'})` };
  } catch (error: any) {
    return { estado: 'fallido', detalle: `Error SMTP: ${String(error?.message ?? error).slice(0, 300)}` };
  }
}
