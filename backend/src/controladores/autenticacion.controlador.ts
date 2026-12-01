import { Request, Response } from 'express';
import { z } from 'zod';
import { contrasenaSegura, tipoDocumentoIdentidad, validarNumeroDocumento } from '../validaciones/comunes';
import * as servicio from '../servicios/autenticacion.servicio';
import { ErrorHttp } from '../utilidades/errores';

const esquemaInicioSesion = z.object({ correo: z.string().trim().email().max(160), contrasena: z.string().min(1).max(100) });

const esquemaRegistro = z
  .object({
    tipo_documento: tipoDocumentoIdentidad,
    numero_documento: z.string().trim().min(6).max(15),
    nombres: z.string().trim().min(2).max(100),
    apellidos: z.string().trim().min(2).max(100),
    correo: z.string().trim().email().max(160),
    telefono: z.string().trim().regex(/^[0-9+\- ]{6,20}$/, 'Teléfono inválido').optional().nullable(),
    direccion: z.string().trim().max(255).optional().nullable(),
    contrasena: contrasenaSegura,
    consentimiento_datos: z.literal(true, { errorMap: () => ({ message: 'Debe aceptar el tratamiento de datos personales para registrarse' }) }),
  })
  .superRefine((d, ctx) => {
    const error = validarNumeroDocumento(d.tipo_documento, d.numero_documento);
    if (error) ctx.addIssue({ code: 'custom', path: ['numero_documento'], message: error });
  });

export async function iniciarSesion(req: Request, res: Response) {
  const { correo, contrasena } = esquemaInicioSesion.parse(req.body);
  res.json(await servicio.iniciarSesion(correo, contrasena, req));
}

export async function cerrarSesion(req: Request, res: Response) {
  await servicio.cerrarSesion(req.usuario!.id, req);
  res.json({ mensaje: 'Sesión cerrada correctamente' });
}

export async function perfil(req: Request, res: Response) {
  res.json({ usuario: req.usuario });
}

export async function registrarCiudadano(req: Request, res: Response) {
  const { consentimiento_datos: _c, ...datos } = esquemaRegistro.parse(req.body);
  await servicio.registrarCiudadano(datos, req);
  res.status(201).json({ mensaje: 'Cuenta creada correctamente. Ya puede iniciar sesión' });
}

export async function registrarPostulante(req: Request, res: Response) {
  const { consentimiento_datos: _c, direccion: _d, ...datos } = esquemaRegistro.parse(req.body);
  await servicio.registrarPostulante(datos, req);
  res.status(201).json({ mensaje: 'Cuenta de postulante creada correctamente. Ya puede iniciar sesión' });
}

export async function recuperar(req: Request, res: Response) {
  const { correo } = z.object({ correo: z.string().trim().email() }).parse(req.body);
  const resultado = await servicio.solicitarRecuperacion(correo, req);
  res.json({
    mensaje: 'Si el correo está registrado, recibirá instrucciones para restablecer su contraseña',
    ...(resultado.tokenDemostracion ? { modo_demostracion: true, token_demostracion: resultado.tokenDemostracion } : {}),
  });
}

export async function restablecer(req: Request, res: Response) {
  const { token, contrasena_nueva } = z.object({ token: z.string().min(32).max(200), contrasena_nueva: contrasenaSegura }).parse(req.body);
  await servicio.restablecerContrasena(token, contrasena_nueva, req);
  res.json({ mensaje: 'Contraseña restablecida. Inicie sesión con su nueva contraseña' });
}

export async function cambiarContrasena(req: Request, res: Response) {
  const { contrasena_actual, contrasena_nueva } = z.object({ contrasena_actual: z.string().min(1), contrasena_nueva: contrasenaSegura }).parse(req.body);
  if (contrasena_actual === contrasena_nueva) throw new ErrorHttp(400, 'La nueva contraseña debe ser distinta de la actual');
  await servicio.cambiarContrasena(req.usuario!.id, contrasena_actual, contrasena_nueva, req);
  res.json({ mensaje: 'Contraseña actualizada. Debe iniciar sesión nuevamente' });
}
