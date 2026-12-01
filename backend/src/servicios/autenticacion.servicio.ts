import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { consultarUno, ejecutar, transaccion } from '../configuracion/base_datos';
import { entorno } from '../configuracion/entorno';
import { cargarUsuarioAutenticado, firmarToken } from '../middleware/autenticacion';
import { ErrorHttp, conflicto } from '../utilidades/errores';
import { enviarCorreo } from './correo.servicio';
import { registrarAuditoria } from './auditoria.servicio';
import { Request } from 'express';

const HASH_FICTICIO = bcrypt.hashSync('contrasena-ficticia-para-igualar-tiempos', 10);

export const hashearContrasena = (contrasena: string) => bcrypt.hash(contrasena, entorno.seguridad.rondasHash);

export async function iniciarSesion(correo: string, contrasena: string, req: Request) {
  const usuario = await consultarUno<any>('SELECT * FROM usuarios WHERE correo = ?', [correo.toLowerCase()]);
  if (!usuario) {
    await bcrypt.compare(contrasena, HASH_FICTICIO);
    await registrarAuditoria({ req, usuarioCorreo: correo, accion: 'inicio_sesion_fallido', entidad: 'usuarios', cambios: { motivo: 'usuario_inexistente' } });
    throw new ErrorHttp(401, 'Correo o contraseña incorrectos');
  }
  if (usuario.bloqueado_hasta && new Date(usuario.bloqueado_hasta) > new Date()) {
    const minutos = Math.ceil((new Date(usuario.bloqueado_hasta).getTime() - Date.now()) / 60000);
    throw new ErrorHttp(423, `La cuenta está bloqueada temporalmente por intentos fallidos. Intente nuevamente en ${minutos} minuto(s)`);
  }
  if (!usuario.activo) throw new ErrorHttp(403, 'La cuenta se encuentra desactivada. Contacte al administrador');

  const correcta = await bcrypt.compare(contrasena, usuario.contrasena_hash);
  if (!correcta) {
    const intentos = usuario.intentos_fallidos + 1;
    if (intentos >= entorno.seguridad.intentosMaximos) {
      await ejecutar('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE) WHERE id = ?', [
        entorno.seguridad.minutosBloqueo,
        usuario.id,
      ]);
      await registrarAuditoria({ req, usuarioId: usuario.id, usuarioCorreo: usuario.correo, accion: 'cuenta_bloqueada', entidad: 'usuarios', entidadId: usuario.id });
      throw new ErrorHttp(423, `Demasiados intentos fallidos. La cuenta se bloqueó por ${entorno.seguridad.minutosBloqueo} minutos`);
    }
    await ejecutar('UPDATE usuarios SET intentos_fallidos = ? WHERE id = ?', [intentos, usuario.id]);
    await registrarAuditoria({ req, usuarioId: usuario.id, usuarioCorreo: usuario.correo, accion: 'inicio_sesion_fallido', entidad: 'usuarios', entidadId: usuario.id });
    const restantes = entorno.seguridad.intentosMaximos - intentos;
    throw new ErrorHttp(401, `Correo o contraseña incorrectos. Intentos restantes antes del bloqueo: ${restantes}`);
  }

  await ejecutar('UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = UTC_TIMESTAMP() WHERE id = ?', [usuario.id]);
  const datos = await cargarUsuarioAutenticado(usuario.id);
  if (!datos) throw new ErrorHttp(500, 'No se pudo cargar el usuario');
  await registrarAuditoria({ req, usuarioId: usuario.id, usuarioCorreo: usuario.correo, accion: 'inicio_sesion', entidad: 'usuarios', entidadId: usuario.id });
  const { versionSesion, activo: _a, ...publico } = datos;
  return { token: firmarToken(usuario.id, versionSesion), usuario: publico };
}

export async function cerrarSesion(usuarioId: number, req: Request) {
  await ejecutar('UPDATE usuarios SET version_sesion = version_sesion + 1 WHERE id = ?', [usuarioId]);
  await registrarAuditoria({ req, accion: 'cierre_sesion', entidad: 'usuarios', entidadId: usuarioId });
}

interface DatosRegistro {
  tipo_documento: 'DNI' | 'CE' | 'PASAPORTE' | 'RUC';
  numero_documento: string;
  nombres: string;
  apellidos: string;
  correo: string;
  telefono?: string | null;
  direccion?: string | null;
  contrasena: string;
}

async function crearUsuarioConRol(conexion: any, datos: DatosRegistro, rolCodigo: string): Promise<number> {
  const hash = await hashearContrasena(datos.contrasena);
  const resultado = await ejecutar(
    'INSERT INTO usuarios (correo, contrasena_hash, nombres, apellidos) VALUES (?, ?, ?, ?)',
    [datos.correo.toLowerCase(), hash, datos.nombres, datos.apellidos],
    conexion,
  );
  await ejecutar('INSERT INTO usuarios_roles (usuario_id, rol_id) SELECT ?, id FROM roles WHERE codigo = ?', [resultado.insertId, rolCodigo], conexion);
  return resultado.insertId;
}

export async function registrarCiudadano(datos: DatosRegistro, req: Request) {
  const existenteCorreo = await consultarUno('SELECT id FROM usuarios WHERE correo = ?', [datos.correo.toLowerCase()]);
  if (existenteCorreo) throw conflicto('Ya existe una cuenta con ese correo electrónico');
  const ciudadano = await consultarUno<any>('SELECT id, usuario_id, correo FROM ciudadanos WHERE tipo_documento = ? AND numero_documento = ?', [
    datos.tipo_documento,
    datos.numero_documento,
  ]);
  if (ciudadano?.usuario_id) throw conflicto('Ese documento de identidad ya tiene una cuenta registrada');
  if (ciudadano && ciudadano.correo && ciudadano.correo.toLowerCase() !== datos.correo.toLowerCase()) {
    throw conflicto('Ese documento ya está registrado con otro correo. Acérquese a Mesa de Partes para actualizar sus datos');
  }
  const usuarioId = await transaccion(async (conexion) => {
    const id = await crearUsuarioConRol(conexion, datos, 'ciudadano');
    if (ciudadano) {
      await ejecutar('UPDATE ciudadanos SET usuario_id = ?, correo = ?, consentimiento_datos = 1, fecha_consentimiento = UTC_TIMESTAMP() WHERE id = ?', [id, datos.correo.toLowerCase(), ciudadano.id], conexion);
    } else {
      await ejecutar(
        `INSERT INTO ciudadanos (usuario_id, tipo_documento, numero_documento, nombres, apellidos, correo, telefono, direccion, consentimiento_datos, fecha_consentimiento)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, UTC_TIMESTAMP())`,
        [id, datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, datos.correo.toLowerCase(), datos.telefono ?? null, datos.direccion ?? null],
        conexion,
      );
    }
    return id;
  });
  await registrarAuditoria({ req, usuarioId, usuarioCorreo: datos.correo, accion: 'registro_ciudadano', entidad: 'usuarios', entidadId: usuarioId });
  return usuarioId;
}

export async function registrarPostulante(datos: Omit<DatosRegistro, 'direccion'>, req: Request) {
  if (await consultarUno('SELECT id FROM usuarios WHERE correo = ?', [datos.correo.toLowerCase()])) {
    throw conflicto('Ya existe una cuenta con ese correo electrónico');
  }
  if (datos.tipo_documento === 'RUC') throw new ErrorHttp(400, 'Los postulantes deben registrarse con DNI, carnet de extranjería o pasaporte');
  const existente = await consultarUno<any>('SELECT id, usuario_id, correo FROM postulantes WHERE tipo_documento = ? AND numero_documento = ?', [
    datos.tipo_documento,
    datos.numero_documento,
  ]);
  if (existente?.usuario_id) throw conflicto('Ese documento de identidad ya tiene una cuenta registrada');
  if (existente && existente.correo.toLowerCase() !== datos.correo.toLowerCase()) {
    throw conflicto('Ese documento ya está registrado con otro correo. Contacte a Recursos Humanos');
  }
  const usuarioId = await transaccion(async (conexion) => {
    const id = await crearUsuarioConRol(conexion, { ...datos, direccion: null }, 'postulante');
    if (existente) {
      await ejecutar('UPDATE postulantes SET usuario_id = ?, consentimiento_datos = 1 WHERE id = ?', [id, existente.id], conexion);
    } else {
      await ejecutar(
        `INSERT INTO postulantes (usuario_id, tipo_documento, numero_documento, nombres, apellidos, correo, telefono, consentimiento_datos)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [id, datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, datos.correo.toLowerCase(), datos.telefono ?? null],
        conexion,
      );
    }
    return id;
  });
  await registrarAuditoria({ req, usuarioId, usuarioCorreo: datos.correo, accion: 'registro_postulante', entidad: 'usuarios', entidadId: usuarioId });
  return usuarioId;
}

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** Genera un token de recuperación. Responde igual exista o no el correo (evita enumeración de cuentas). */
export async function solicitarRecuperacion(correo: string, req: Request): Promise<{ tokenDemostracion?: string }> {
  const usuario = await consultarUno<any>('SELECT id, correo, nombres FROM usuarios WHERE correo = ? AND activo = 1', [correo.toLowerCase()]);
  if (!usuario) return {};
  const token = crypto.randomBytes(32).toString('hex');
  await ejecutar('UPDATE tokens_recuperacion SET usado = 1 WHERE usuario_id = ? AND usado = 0', [usuario.id]);
  await ejecutar('INSERT INTO tokens_recuperacion (usuario_id, token_hash, expira_en) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 60 MINUTE))', [usuario.id, hashToken(token)]);
  const enlace = `${entorno.frontend.urlPublica}/restablecer-contrasena?token=${token}`;
  const resultado = await enviarCorreo(
    usuario.correo,
    'Recuperación de contraseña - Municipalidad de Yau',
    `Hola ${usuario.nombres},\n\nRecibimos una solicitud para restablecer su contraseña. Use este enlace (válido por 60 minutos):\n${enlace}\n\nSi no fue usted, ignore este mensaje.`,
  );
  await registrarAuditoria({ req, usuarioId: usuario.id, usuarioCorreo: usuario.correo, accion: 'solicitud_recuperacion', entidad: 'usuarios', entidadId: usuario.id, cambios: { correo: resultado.estado } });
  // Solo en modo demostración (sin SMTP real y fuera de producción) se devuelve el token para poder probar el flujo.
  if (!entorno.esProduccion && resultado.estado !== 'enviado') return { tokenDemostracion: token };
  return {};
}

export async function restablecerContrasena(token: string, contrasenaNueva: string, req: Request) {
  const fila = await consultarUno<any>(
    'SELECT id, usuario_id FROM tokens_recuperacion WHERE token_hash = ? AND usado = 0 AND expira_en > UTC_TIMESTAMP()',
    [hashToken(token)],
  );
  if (!fila) throw new ErrorHttp(400, 'El enlace de recuperación no es válido o ha expirado');
  const hash = await hashearContrasena(contrasenaNueva);
  await transaccion(async (conexion) => {
    await ejecutar('UPDATE usuarios SET contrasena_hash = ?, intentos_fallidos = 0, bloqueado_hasta = NULL, version_sesion = version_sesion + 1 WHERE id = ?', [hash, fila.usuario_id], conexion);
    await ejecutar('UPDATE tokens_recuperacion SET usado = 1 WHERE id = ?', [fila.id], conexion);
  });
  await registrarAuditoria({ req, usuarioId: fila.usuario_id, accion: 'restablecer_contrasena', entidad: 'usuarios', entidadId: fila.usuario_id });
}

export async function cambiarContrasena(usuarioId: number, actual: string, nueva: string, req: Request) {
  const usuario = await consultarUno<any>('SELECT contrasena_hash FROM usuarios WHERE id = ?', [usuarioId]);
  if (!usuario || !(await bcrypt.compare(actual, usuario.contrasena_hash))) throw new ErrorHttp(400, 'La contraseña actual es incorrecta');
  await ejecutar('UPDATE usuarios SET contrasena_hash = ?, version_sesion = version_sesion + 1 WHERE id = ?', [await hashearContrasena(nueva), usuarioId]);
  await registrarAuditoria({ req, accion: 'cambio_contrasena', entidad: 'usuarios', entidadId: usuarioId });
}
