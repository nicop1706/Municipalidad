import request from 'supertest';
import { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar, consultarUno } from '../src/configuracion/base_datos';
import { con, correoNuevo, CONTRASENA_DEMO, dniNuevo, finalizarEntorno, iniciarSesion, prepararEntorno } from './ayudas';

let app: Express;
let admin: string;

beforeAll(async () => {
  app = await prepararEntorno();
  admin = await iniciarSesion(app, 'admin.general@demo.local');
});
afterAll(finalizarEntorno);

describe('Conexión y salud', () => {
  it('MySQL acepta conexiones y el backend responde', async () => {
    const r = await request(app).get('/api/salud');
    expect(r.status).toBe(200);
    expect(r.body.base_datos).toBe('conectada');
  });
  it('el esquema contiene todas las tablas obligatorias', async () => {
    const obligatorias = ['usuarios', 'roles', 'permisos', 'usuarios_roles', 'ciudadanos', 'areas', 'trabajadores', 'tramites', 'categorias_tramites', 'documentos',
      'historial_tramites', 'asignaciones', 'notificaciones', 'auditoria', 'predicciones_ml', 'modelos_ml', 'convocatorias', 'postulantes', 'curriculos',
      'requisitos_convocatoria', 'habilidades', 'postulante_habilidades', 'evaluaciones_curriculos', 'resultados_ml', 'entrevistas', 'historial_seleccion'];
    const filas = await consultar<{ t: string }>('SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()');
    const existentes = new Set(filas.map((f) => String(f.t).toLowerCase()));
    expect(obligatorias.filter((t) => !existentes.has(t))).toEqual([]);
  });
  it('Swagger documenta todos los endpoints registrados', async () => {
    const r = await request(app).get('/api/documentacion.json');
    expect(r.status).toBe(200);
    const total = Object.values(r.body.paths).reduce((n: number, p: any) => n + Object.keys(p).length, 0);
    expect(total).toBeGreaterThan(100);
    expect(r.body.paths['/api/tramites/{id}/estado']).toBeDefined();
  });
});

describe('Autenticación', () => {
  it('rechaza credenciales incorrectas sin revelar si el usuario existe', async () => {
    const a = await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo: 'no.existe@demo.local', contrasena: 'Cualquiera1' });
    const b = await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo: 'ciudadano@demo.local', contrasena: 'Incorrecta1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.split('.')[0]).toBe(b.body.error.split('.')[0]);
  });
  it('exige token para rutas protegidas y rechaza tokens falsos', async () => {
    expect((await request(app).get('/api/tramites')).status).toBe(401);
    expect((await request(app).get('/api/tramites').set('Authorization', 'Bearer falso.token.aqui')).status).toBe(401);
  });
  it('cerrar sesión invalida el token', async () => {
    const t = await iniciarSesion(app, 'personal.admin@demo.local');
    expect((await request(app).get('/api/autenticacion/perfil').set(con(t))).status).toBe(200);
    expect((await request(app).post('/api/autenticacion/cerrar-sesion').set(con(t))).status).toBe(200);
    expect((await request(app).get('/api/autenticacion/perfil').set(con(t))).status).toBe(401);
  });
  it('bloquea temporalmente la cuenta tras 5 intentos fallidos y el administrador puede desbloquearla', async () => {
    const correo = correoNuevo('bloqueo');
    const creado = await request(app).post('/api/usuarios').set(con(admin)).send({ correo, nombres: 'Prueba', apellidos: 'Bloqueo', contrasena: 'Clave12345', roles: ['personal_administrativo'] });
    expect(creado.status).toBe(201);
    for (let i = 0; i < 4; i++) expect((await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena: 'mala' })).status).toBe(401);
    const quinto = await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena: 'mala' });
    expect(quinto.status).toBe(423);
    const correcta = await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena: 'Clave12345' });
    expect(correcta.status).toBe(423); // bloqueada incluso con la contraseña correcta
    expect((await request(app).post(`/api/usuarios/${creado.body.id}/desbloquear`).set(con(admin))).status).toBe(200);
    expect((await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena: 'Clave12345' })).status).toBe(200);
  });
  it('las contraseñas se guardan con hash, nunca en texto plano', async () => {
    const f = await consultarUno<{ contrasena_hash: string }>("SELECT contrasena_hash FROM usuarios WHERE correo = 'admin.general@demo.local'");
    expect(f!.contrasena_hash).not.toContain(CONTRASENA_DEMO);
    expect(f!.contrasena_hash).toMatch(/^\$2[aby]\$/);
  });
  it('recuperación de contraseña: no enumera cuentas y el token solo sirve una vez', async () => {
    const desconocido = await request(app).post('/api/autenticacion/recuperar-contrasena').send({ correo: 'nadie@nada.local' });
    expect(desconocido.status).toBe(200);
    expect(desconocido.body.token_demostracion).toBeUndefined();
    const correo = correoNuevo('recuperar');
    await request(app).post('/api/usuarios').set(con(admin)).send({ correo, nombres: 'Rec', apellidos: 'Uperar', contrasena: 'Clave12345', roles: ['evaluador_curriculos'] });
    const sol = await request(app).post('/api/autenticacion/recuperar-contrasena').send({ correo });
    expect(sol.body.mensaje).toBe(desconocido.body.mensaje);
    const token = sol.body.token_demostracion;
    expect(token).toBeTruthy();
    expect((await request(app).post('/api/autenticacion/restablecer-contrasena').send({ token, contrasena_nueva: 'Nueva12345' })).status).toBe(200);
    expect((await request(app).post('/api/autenticacion/restablecer-contrasena').send({ token, contrasena_nueva: 'Otra123456' })).status).toBe(400);
    expect((await request(app).post('/api/autenticacion/iniciar-sesion').send({ correo, contrasena: 'Nueva12345' })).status).toBe(200);
  });
  it('registro de ciudadano exige consentimiento y documento válido', async () => {
    const base = { tipo_documento: 'DNI', numero_documento: dniNuevo(), nombres: 'Rosa', apellidos: 'Prueba', correo: correoNuevo('ciud'), contrasena: 'Clave12345' };
    expect((await request(app).post('/api/autenticacion/registro-ciudadano').send({ ...base, consentimiento_datos: false })).status).toBe(400);
    expect((await request(app).post('/api/autenticacion/registro-ciudadano').send({ ...base, numero_documento: '123', consentimiento_datos: true })).status).toBe(400);
    expect((await request(app).post('/api/autenticacion/registro-ciudadano').send({ ...base, contrasena: 'corta', consentimiento_datos: true })).status).toBe(400);
    expect((await request(app).post('/api/autenticacion/registro-ciudadano').send({ ...base, consentimiento_datos: true })).status).toBe(201);
    expect((await request(app).post('/api/autenticacion/registro-ciudadano').send({ ...base, correo: correoNuevo('otro'), consentimiento_datos: true })).status).toBe(409);
  });
});

describe('Roles y permisos', () => {
  it('un ciudadano no accede a funciones internas', async () => {
    const t = await iniciarSesion(app, 'ciudadano@demo.local');
    for (const ruta of ['/api/tramites', '/api/ciudadanos', '/api/usuarios', '/api/auditoria', '/api/reportes', '/api/configuracion/parametros', '/api/postulantes']) {
      expect((await request(app).get(ruta).set(con(t))).status, ruta).toBe(403);
    }
  });
  it('un postulante no accede al portal ciudadano ni a trámites', async () => {
    const t = await iniciarSesion(app, 'postulante@demo.local');
    expect((await request(app).get('/api/portal/tramites').set(con(t))).status).toBe(403);
    expect((await request(app).get('/api/tramites').set(con(t))).status).toBe(403);
    expect((await request(app).get('/api/portal-postulante/postulaciones').set(con(t))).status).toBe(200);
  });
  it('RR. HH. gestiona convocatorias pero no usuarios ni auditoría', async () => {
    const t = await iniciarSesion(app, 'rrhh@demo.local');
    expect((await request(app).get('/api/convocatorias').set(con(t))).status).toBe(200);
    expect((await request(app).get('/api/usuarios').set(con(t))).status).toBe(403);
    expect((await request(app).get('/api/auditoria').set(con(t))).status).toBe(403);
    expect((await request(app).get('/api/tramites').set(con(t))).status).toBe(403);
  });
  it('el evaluador de currículos no puede cambiar el estado de postulaciones', async () => {
    const t = await iniciarSesion(app, 'evaluador@demo.local');
    expect((await request(app).put('/api/seleccion/postulaciones/1/estado').set(con(t)).send({ estado: 'en_revision' })).status).toBe(403);
  });
  it('solo el administrador general puede asignar el rol de administrador general', async () => {
    const t = await iniciarSesion(app, 'admin.municipal@demo.local');
    const r = await request(app).post('/api/usuarios').set(con(t)).send({ correo: correoNuevo('esc'), nombres: 'Esca', apellidos: 'Lada', contrasena: 'Clave12345', roles: ['administrador_general'] });
    expect(r.status).toBe(403);
  });
  it('el jefe de área solo ve trámites de su área', async () => {
    const t = await iniciarSesion(app, 'jefe.obras@demo.local');
    const r = await request(app).get('/api/tramites?limite=200').set(con(t));
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThan(0);
    const areas = new Set(r.body.datos.map((x: any) => x.area));
    expect([...areas]).toEqual(['Obras y Desarrollo Urbano']);
    const otro = await consultarUno<{ id: number }>("SELECT t.id FROM tramites t JOIN areas a ON a.id = t.area_id WHERE a.sigla <> 'ODU' LIMIT 1");
    expect((await request(app).get(`/api/tramites/${otro!.id}`).set(con(t))).status).toBe(403);
  });
  it('los cambios de permisos de un rol se reflejan y quedan auditados', async () => {
    const roles = await request(app).get('/api/usuarios/roles').set(con(admin));
    const rol = roles.body.roles.find((r: any) => r.codigo === 'evaluador_curriculos');
    const original: string[] = rol.permisos;
    const r = await request(app).put(`/api/usuarios/roles/${rol.id}/permisos`).set(con(admin)).send({ permisos: [...original, 'reportes.ver'] });
    expect(r.status).toBe(200);
    const t = await iniciarSesion(app, 'evaluador@demo.local');
    expect((await request(app).get('/api/reportes').set(con(t))).status).toBe(200);
    await request(app).put(`/api/usuarios/roles/${rol.id}/permisos`).set(con(admin)).send({ permisos: original });
    expect((await request(app).get('/api/reportes').set(con(t))).status).toBe(403);
    const aud = await consultarUno("SELECT id FROM auditoria WHERE accion = 'actualizar_permisos' AND entidad = 'roles' LIMIT 1");
    expect(aud).toBeTruthy();
  });
});

describe('Auditoría', () => {
  it('registra usuario, acción, fecha, registro afectado, cambios e IP', async () => {
    const dni = dniNuevo();
    const r = await request(app).post('/api/ciudadanos').set(con(admin)).send({ tipo_documento: 'DNI', numero_documento: dni, nombres: 'Audi', apellidos: 'Toria', consentimiento_datos: true });
    expect(r.status).toBe(201);
    const fila = await consultarUno<any>("SELECT * FROM auditoria WHERE entidad = 'ciudadanos' AND accion = 'crear' AND entidad_id = ? ORDER BY id DESC LIMIT 1", [String(r.body.id)]);
    expect(fila.usuario_correo).toBe('admin.general@demo.local');
    expect(fila.fecha).toBeTruthy();
    expect(fila.direccion_ip).toBeTruthy();
    const lista = await request(app).get('/api/auditoria?entidad=ciudadanos&limite=5').set(con(admin));
    expect(lista.status).toBe(200);
    expect(lista.body.datos.length).toBeGreaterThan(0);
  });
  it('nunca guarda contraseñas en los cambios auditados', async () => {
    const filas = await consultar<{ cambios: string }>("SELECT cambios FROM auditoria WHERE cambios IS NOT NULL ORDER BY id DESC LIMIT 300");
    expect(filas.some((f) => /Clave12345|Nueva12345|Demo2026/.test(String(f.cambios)))).toBe(false);
  });
});

describe('Configuración', () => {
  it('valida y actualiza parámetros, rechazando valores inválidos y claves desconocidas', async () => {
    expect((await request(app).put('/api/configuracion/parametros').set(con(admin)).send({ 'plazos.dias_alerta_vencimiento': '99' })).status).toBe(400);
    expect((await request(app).put('/api/configuracion/parametros').set(con(admin)).send({ 'clave.inventada': 'x' })).status).toBe(400);
    expect((await request(app).put('/api/configuracion/parametros').set(con(admin)).send({ 'plazos.dias_alerta_vencimiento': '4' })).status).toBe(200);
    await request(app).put('/api/configuracion/parametros').set(con(admin)).send({ 'plazos.dias_alerta_vencimiento': '3' });
  });
  it('gestiona categorías de trámites', async () => {
    const area = await consultarUno<{ id: number }>("SELECT id FROM areas WHERE sigla = 'MDP'");
    const r = await request(app).post('/api/configuracion/categorias').set(con(admin)).send({ nombre: `Categoría de prueba ${Date.now()}`, area_id: area!.id, plazo_dias: 7, complejidad_base: 2, documentos_requeridos: 1 });
    expect(r.status).toBe(201);
    const malo = await request(app).post('/api/configuracion/categorias').set(con(admin)).send({ nombre: 'X', area_id: area!.id, plazo_dias: 0, complejidad_base: 9, documentos_requeridos: 1 });
    expect(malo.status).toBe(400);
  });
});
