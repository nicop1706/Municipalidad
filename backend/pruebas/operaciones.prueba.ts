import request from 'supertest';
import { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultar, consultarUno } from '../src/configuracion/base_datos';
import { con, correoNuevo, dniNuevo, finalizarEntorno, iniciarSesion, motorMLDisponible, pdfMinimo, prepararEntorno } from './ayudas';

let app: Express;
let admin: string;
let personal: string;
let ciudadanoId: number;
let categoriaId: number;
let mlListo = false;

beforeAll(async () => {
  app = await prepararEntorno();
  admin = await iniciarSesion(app, 'admin.general@demo.local');
  personal = await iniciarSesion(app, 'personal.admin@demo.local');
  mlListo = await motorMLDisponible();
  const c = await request(app).post('/api/ciudadanos').set(con(personal)).send({ tipo_documento: 'DNI', numero_documento: dniNuevo(), nombres: 'Cora', apellidos: 'Operaciones', correo: correoNuevo('cora'), consentimiento_datos: true });
  ciudadanoId = c.body.id;
  categoriaId = (await consultarUno<{ id: number }>("SELECT id FROM categorias_tramites WHERE nombre = 'Constancia de no adeudo'"))!.id;
});
afterAll(finalizarEntorno);

async function nuevoTramite(asunto = 'Solicitud de constancia de no adeudo tributario') {
  const r = await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: ciudadanoId, categoria_id: categoriaId, asunto });
  expect(r.status).toBe(201);
  return r.body as { id: number; codigo: string; codigo_seguimiento: string };
}

describe('Ciudadanos', () => {
  it('valida el documento según su tipo y exige consentimiento', async () => {
    const base = { nombres: 'Val', apellidos: 'Idación' };
    expect((await request(app).post('/api/ciudadanos').set(con(personal)).send({ ...base, tipo_documento: 'DNI', numero_documento: '1234', consentimiento_datos: true })).status).toBe(400);
    expect((await request(app).post('/api/ciudadanos').set(con(personal)).send({ ...base, tipo_documento: 'RUC', numero_documento: '12345678901', consentimiento_datos: true })).status).toBe(400);
    expect((await request(app).post('/api/ciudadanos').set(con(personal)).send({ ...base, tipo_documento: 'DNI', numero_documento: dniNuevo(), consentimiento_datos: false })).status).toBe(409);
    expect((await request(app).post('/api/ciudadanos').set(con(personal)).send({ ...base, tipo_documento: 'DNI', numero_documento: dniNuevo(), correo: 'no-es-correo', consentimiento_datos: true })).status).toBe(400);
  });
  it('impide documentos duplicados, busca por documento y enmascara el número en listados', async () => {
    const dni = dniNuevo();
    const mk = () => request(app).post('/api/ciudadanos').set(con(personal)).send({ tipo_documento: 'DNI', numero_documento: dni, nombres: 'Dup', apellidos: 'Licado', consentimiento_datos: true });
    const a = await mk();
    expect(a.status).toBe(201);
    expect((await mk()).status).toBe(409);
    expect((await request(app).get(`/api/ciudadanos/documento/${dni}`).set(con(personal))).body.id).toBe(a.body.id);
    const lista = await request(app).get(`/api/ciudadanos?busqueda=${dni}`).set(con(personal));
    expect(lista.body.datos[0].numero_documento).toBe('*****' + dni.slice(-3));
    const detalle = await request(app).get(`/api/ciudadanos/${a.body.id}`).set(con(personal));
    expect(detalle.body.ciudadano.numero_documento).toBe(dni);
  });
  it('edita datos de contacto y consulta historial y solicitudes', async () => {
    expect((await request(app).put(`/api/ciudadanos/${ciudadanoId}`).set(con(personal)).send({ tipo_documento: 'DNI', numero_documento: (await consultarUno<any>('SELECT numero_documento FROM ciudadanos WHERE id = ?', [ciudadanoId]))!.numero_documento, nombres: 'Cora', apellidos: 'Operaciones', telefono: '999888777' })).status).toBe(200);
    await nuevoTramite();
    const d = await request(app).get(`/api/ciudadanos/${ciudadanoId}`).set(con(personal));
    expect(d.body.ciudadano.telefono).toBe('999888777');
    expect(d.body.ciudadano.correo).toMatch(/^cora\..*@prueba\.local$/); // el correo no enviado se conserva
    expect(d.body.solicitudes.length).toBeGreaterThan(0);
    expect(d.body.historial.length).toBeGreaterThan(0);
  });
});

describe('Trámites', () => {
  it('registra con código único, plazo de la categoría, asignación automática e historial', async () => {
    const t = await nuevoTramite();
    expect(t.codigo).toMatch(/^TR-\d{4}-\d{6}$/);
    expect(t.codigo_seguimiento).toMatch(/^[A-Z0-9]{12}$/);
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(personal));
    expect(d.body.estado).toBe('registrado');
    expect(d.body.responsable).toBeTruthy();
    expect(d.body.historial[0].accion).toBeDefined();
    expect(d.body.asignaciones.length).toBe(1);
  });
  it('valida datos de entrada', async () => {
    expect((await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: ciudadanoId, categoria_id: categoriaId, asunto: 'abc' })).status).toBe(400);
    expect((await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: 99999999, categoria_id: categoriaId, asunto: 'Asunto válido largo' })).status).toBe(404);
    expect((await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: ciudadanoId, categoria_id: categoriaId, asunto: 'Asunto válido largo', fecha_limite: '2001-01-01' })).status).toBe(400);
  });
  it('aplica el flujo de estados, exige observación y registra el historial cronológico', async () => {
    const t = await nuevoTramite();
    const cambiar = (estado: string, observacion?: string) => request(app).post(`/api/tramites/${t.id}/estado`).set(con(admin)).send({ estado, observacion });
    expect((await cambiar('finalizado')).status).toBe(400); // salto no permitido
    expect((await cambiar('aprobado')).status).toBe(400);
    expect((await cambiar('observado')).status).toBe(400); // sin observación
    expect((await cambiar('en_evaluacion')).status).toBe(200);
    expect((await cambiar('observado', 'Falta copia del documento de identidad')).status).toBe(200);
    expect((await cambiar('pendiente_subsanacion')).status).toBe(200);
    expect((await cambiar('en_evaluacion')).status).toBe(200);
    expect((await cambiar('aprobado')).status).toBe(200);
    expect((await cambiar('finalizado')).status).toBe(200);
    expect((await cambiar('en_evaluacion')).status).toBe(400); // finalizado es terminal
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(admin));
    expect(d.body.fecha_finalizacion).toBeTruthy();
    const cambios = d.body.historial.filter((h: any) => h.accion === 'cambio_estado').map((h: any) => h.estado_nuevo).reverse();
    expect(cambios).toEqual(['en_evaluacion', 'observado', 'pendiente_subsanacion', 'en_evaluacion', 'aprobado', 'finalizado']);
  });
  it('anular exige permiso y motivo, y bloquea cambios posteriores', async () => {
    const t = await nuevoTramite();
    const esp = await iniciarSesion(app, 'especialista@demo.local');
    expect((await request(app).post(`/api/tramites/${t.id}/anular`).set(con(esp)).send({ motivo: 'Motivo suficientemente largo' })).status).toBe(403);
    expect((await request(app).post(`/api/tramites/${t.id}/anular`).set(con(admin)).send({ motivo: 'corto' })).status).toBe(400);
    expect((await request(app).post(`/api/tramites/${t.id}/anular`).set(con(admin)).send({ motivo: 'Registrado por error del solicitante' })).status).toBe(200);
    expect((await request(app).post(`/api/tramites/${t.id}/estado`).set(con(admin)).send({ estado: 'en_evaluacion' })).status).toBe(409);
    expect((await request(app).post(`/api/tramites/${t.id}/anular`).set(con(admin)).send({ motivo: 'Registrado por error del solicitante' })).status).toBe(409);
  });
  it('la prioridad solo la cambia personal autorizado y con justificación, y queda registrada', async () => {
    const t = await nuevoTramite();
    expect((await request(app).put(`/api/tramites/${t.id}/prioridad`).set(con(admin)).send({ prioridad: 'critica', justificacion: 'corta' })).status).toBe(400);
    expect((await request(app).put(`/api/tramites/${t.id}/prioridad`).set(con(personal)).send({ prioridad: 'critica', justificacion: 'Solicitud de un adulto mayor en riesgo' })).status).toBe(403);
    expect((await request(app).put(`/api/tramites/${t.id}/prioridad`).set(con(admin)).send({ prioridad: 'critica', justificacion: 'Solicitud de un adulto mayor en riesgo' })).status).toBe(200);
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(admin));
    expect(d.body.prioridad).toBe('critica');
    expect(d.body.prioridad_manual).toBe(1);
    expect(d.body.justificacion_prioridad).toContain('adulto mayor');
  });
  it('la recomendación del modelo no pisa una prioridad fijada manualmente', async () => {
    if (!mlListo) return;
    const t = await nuevoTramite();
    await request(app).put(`/api/tramites/${t.id}/prioridad`).set(con(admin)).send({ prioridad: 'baja', justificacion: 'Decisión administrativa documentada' });
    expect((await request(app).post('/api/predicciones/ejecutar').set(con(admin)).send({ tramite_ids: [t.id] })).status).toBe(200);
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(admin));
    expect(d.body.prioridad).toBe('baja');
    expect(d.body.prediccion.prioridad_sugerida).toBeDefined();
  });
  it('asigna dentro del área, rechaza trabajadores de otra área y deriva entre áreas', async () => {
    const t = await nuevoTramite();
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(admin));
    const mismo = await consultarUno<{ id: number }>('SELECT id FROM trabajadores WHERE area_id = ? AND activo = 1 AND id <> ? LIMIT 1', [d.body.area_id, (await consultarUno<any>('SELECT trabajador_id FROM tramites WHERE id = ?', [t.id]))!.trabajador_id]);
    const otro = await consultarUno<{ id: number }>('SELECT id FROM trabajadores WHERE area_id <> ? LIMIT 1', [d.body.area_id]);
    expect((await request(app).post(`/api/tramites/${t.id}/asignar`).set(con(admin)).send({ trabajador_id: mismo!.id })).status).toBe(200);
    expect((await request(app).post(`/api/tramites/${t.id}/asignar`).set(con(admin)).send({ trabajador_id: otro!.id })).status).toBe(400);
    const area = await consultarUno<{ id: number }>("SELECT id FROM areas WHERE sigla = 'SGE'");
    expect((await request(app).post(`/api/tramites/${t.id}/derivar`).set(con(admin)).send({ area_id: area!.id, motivo: 'Corresponde a Secretaría General' })).status).toBe(200);
    expect((await request(app).get(`/api/tramites/${t.id}`).set(con(admin))).body.area_id).toBe(area!.id);
  });
  it('lista con filtros y la bandeja priorizada ordena por prioridad', async () => {
    const lista = await request(app).get('/api/tramites?estado=observado&limite=5').set(con(admin));
    expect(lista.body.datos.every((x: any) => x.estado === 'observado')).toBe(true);
    const bandeja = await request(app).get('/api/tramites/priorizados?limite=100').set(con(admin));
    const orden = ['critica', 'alta', 'media', 'baja'];
    const indices = bandeja.body.datos.map((x: any) => orden.indexOf(x.prioridad));
    expect(indices).toEqual([...indices].sort((a: number, b: number) => a - b));
    expect(bandeja.body.datos.every((x: any) => x.estado !== 'finalizado')).toBe(true);
  });
  it('protege contra inyección SQL en los filtros de búsqueda', async () => {
    const r = await request(app).get("/api/tramites?busqueda=' OR '1'='1' --").set(con(admin));
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(0);
    expect((await request(app).get("/api/ciudadanos?busqueda=1'; DROP TABLE tramites; --").set(con(admin))).status).toBe(200);
    expect(await consultarUno('SELECT COUNT(*) AS n FROM tramites')).toBeTruthy();
  });
});

describe('Documentos', () => {
  it('sube un PDF, lo asocia al trámite, lo visualiza y lo descarga con auditoría', async () => {
    const t = await nuevoTramite();
    const pdf = pdfMinimo('documento de prueba');
    const r = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).field('tipo_documento', 'solicitud').attach('archivo', pdf, 'solicitud.pdf');
    expect(r.status).toBe(201);
    const ver = await request(app).get(`/api/documentos/${r.body.id}/archivo`).set(con(personal));
    expect(ver.status).toBe(200);
    expect(ver.headers['content-type']).toContain('application/pdf');
    expect(ver.headers['content-disposition']).toContain('inline');
    const desc = await request(app).get(`/api/documentos/${r.body.id}/archivo?descargar=true`).set(con(personal));
    expect(desc.headers['content-disposition']).toContain('attachment');
    const aud = await consultar("SELECT accion FROM auditoria WHERE entidad = 'documentos' AND entidad_id = ?", [String(r.body.id)]);
    expect(aud.map((a: any) => a.accion)).toEqual(expect.arrayContaining(['subir', 'visualizar', 'descargar']));
  });
  it('rechaza archivos cuyo contenido real no es PDF/imagen aunque tengan extensión .pdf', async () => {
    const t = await nuevoTramite();
    const falso = Buffer.from('MZ\x90\x00 esto es un ejecutable disfrazado');
    expect((await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).attach('archivo', falso, 'factura.pdf')).status).toBe(400);
    expect((await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).attach('archivo', Buffer.from('<script>alert(1)</script>'), 'x.png')).status).toBe(400);
    expect((await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id))).status).toBe(400);
  });
  it('detecta duplicados en el mismo trámite y entre trámites', async () => {
    const t1 = await nuevoTramite(), t2 = await nuevoTramite();
    const pdf = pdfMinimo('duplicado');
    const a = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t1.id)).attach('archivo', pdf, 'a.pdf');
    expect(a.status).toBe(201);
    expect((await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t1.id)).attach('archivo', pdf, 'copia.pdf')).status).toBe(409);
    const b = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t2.id)).attach('archivo', pdf, 'b.pdf');
    expect(b.status).toBe(201);
    expect(b.body.duplicado_de.length).toBeGreaterThan(0);
  });
  it('controla versiones de un documento', async () => {
    const t = await nuevoTramite();
    const v1 = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).attach('archivo', pdfMinimo('v1'), 'plano.pdf');
    const v2 = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).field('documento_origen_id', String(v1.body.id)).attach('archivo', pdfMinimo('v2'), 'plano.pdf');
    expect(v2.body.version).toBe(2);
    const det = await request(app).get(`/api/documentos/${v2.body.id}`).set(con(personal));
    expect(det.body.versiones.map((v: any) => v.version)).toEqual([1, 2]);
  });
  it('observa un documento y notifica al ciudadano', async () => {
    const t = await nuevoTramite();
    const d = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).attach('archivo', pdfMinimo('obs'), 'dni.pdf');
    expect((await request(app).put(`/api/documentos/${d.body.id}/observar`).set(con(admin)).send({ observacion: 'La imagen no es legible' })).status).toBe(200);
    expect((await consultarUno<any>('SELECT observado FROM documentos WHERE id = ?', [d.body.id]))!.observado).toBe(1);
    const n = await consultarUno("SELECT id FROM notificaciones WHERE tramite_id = ? AND evento = 'documento_observado'", [t.id]);
    expect(n).toBeTruthy();
  });
  it('busca documentos por texto', async () => {
    const r = await request(app).get('/api/documentos?busqueda=demostración&limite=5').set(con(admin));
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThan(0);
  });
  it('si el motor de ML falla, el documento igualmente se guarda con una advertencia', async () => {
    const t = await nuevoTramite();
    const r = await request(app).post('/api/documentos').set(con(personal)).field('tramite_id', String(t.id)).attach('archivo', pdfMinimo('sin-texto'), 'x.pdf');
    expect(r.status).toBe(201);
    if (!mlListo) expect(r.body.advertencia).toBeTruthy();
  });
});

describe('Notificaciones', () => {
  it('genera eventos internos y registra el resultado de cada canal', async () => {
    const t = await nuevoTramite();
    await request(app).post(`/api/tramites/${t.id}/estado`).set(con(admin)).send({ estado: 'en_evaluacion' });
    const filas = await consultar<any>('SELECT canal, estado_envio, detalle_envio, evento FROM notificaciones WHERE tramite_id = ?', [t.id]);
    expect(filas.map((f) => f.evento)).toEqual(expect.arrayContaining(['solicitud_registrada', 'cambio_estado']));
    expect(filas.every((f) => f.estado_envio && f.detalle_envio)).toBe(true);
  });
  it('el correo se omite de forma explícita cuando no hay SMTP configurado (no simula envíos)', async () => {
    const filas = await consultar<any>("SELECT estado_envio, detalle_envio FROM notificaciones WHERE canal = 'correo' ORDER BY id DESC LIMIT 20");
    expect(filas.every((f) => f.estado_envio !== 'enviado')).toBe(true);
  });
  it('lista, cuenta y marca como leídas solo las propias', async () => {
    const tc = await iniciarSesion(app, 'ciudadano@demo.local');
    // La prueba crea sus propias notificaciones sin leer: no depende del estado que dejó una ejecución anterior.
    const usuario = await consultarUno<{ id: number }>("SELECT id FROM usuarios WHERE correo = 'ciudadano@demo.local'");
    for (const n of [1, 2]) {
      await consultar("INSERT INTO notificaciones (usuario_id, evento, titulo, mensaje, canal, estado_envio) VALUES (?, 'cambio_estado', ?, 'Notificación de prueba', 'portal', 'enviado')", [usuario!.id, `Prueba ${n}`]);
    }
    const lista = await request(app).get('/api/notificaciones').set(con(tc));
    expect(lista.body.datos.length).toBeGreaterThanOrEqual(2);
    const antes = (await request(app).get('/api/notificaciones/contador').set(con(tc))).body.no_leidas;
    expect(antes).toBeGreaterThanOrEqual(2);
    // Otro usuario intenta marcar como leída una notificación ajena: no debe tener efecto.
    expect((await request(app).post(`/api/notificaciones/${lista.body.datos[0].id}/leida`).set(con(personal))).status).toBe(200);
    const aun = await request(app).get('/api/notificaciones/contador').set(con(tc));
    expect(aun.body.no_leidas).toBe(antes);
    await request(app).post('/api/notificaciones/marcar-todas').set(con(tc));
    expect((await request(app).get('/api/notificaciones/contador').set(con(tc))).body.no_leidas).toBe(0);
  });
  it('la revisión periódica avisa trámites por vencer o retrasados sin duplicar avisos', async () => {
    const t = await nuevoTramite();
    await consultar('UPDATE tramites SET fecha_limite = DATE_SUB(UTC_DATE(), INTERVAL 2 DAY), es_sintetico = 0 WHERE id = ?', [t.id]);
    const a = await request(app).post('/api/notificaciones/ejecutar-revision').set(con(admin));
    expect(a.status).toBe(200);
    const total1 = (await consultar("SELECT id FROM notificaciones WHERE tramite_id = ? AND evento = 'tramite_retrasado'", [t.id])).length;
    expect(total1).toBeGreaterThan(0);
    await request(app).post('/api/notificaciones/ejecutar-revision').set(con(admin));
    expect((await consultar("SELECT id FROM notificaciones WHERE tramite_id = ? AND evento = 'tramite_retrasado'", [t.id])).length).toBe(total1);
  });
});

describe('Machine Learning de trámites', () => {
  it('lista modelos, resumen y anomalías', async () => {
    expect((await request(app).get('/api/predicciones/resumen').set(con(admin))).status).toBe(200);
    expect((await request(app).get('/api/predicciones/anomalias').set(con(admin))).status).toBe(200);
    const m = await request(app).get('/api/predicciones/modelos').set(con(admin));
    expect(m.status).toBe(200);
    expect(Array.isArray(m.body.registrados)).toBe(true);
  });
  it('los modelos entrenados con datos sintéticos quedan identificados como tales', async () => {
    const filas = await consultar<any>("SELECT origen_datos FROM modelos_ml WHERE activo = 1");
    if (!filas.length) return;
    expect(filas.every((f) => ['sintetico_demostracion', 'historico_real'].includes(f.origen_datos))).toBe(true);
  });
  it('genera predicciones coherentes para trámites abiertos', async () => {
    if (!mlListo) return;
    const t = await nuevoTramite();
    const r = await request(app).post('/api/predicciones/ejecutar').set(con(admin)).send({ tramite_ids: [t.id] });
    expect(r.status).toBe(200);
    const d = await request(app).get(`/api/tramites/${t.id}`).set(con(admin));
    expect(d.body.prediccion.dias_estimados).toBeGreaterThan(0);
    expect(Number(d.body.prediccion.riesgo_retraso)).toBeGreaterThanOrEqual(0);
    expect(Number(d.body.prediccion.riesgo_retraso)).toBeLessThanOrEqual(1);
    expect(['baja', 'media', 'alta', 'critica']).toContain(d.body.prediccion.prioridad_sugerida);
  });
  it('detecta un trámite duplicado', async () => {
    if (!mlListo) return;
    const asunto = `Solicitud de licencia de funcionamiento para bodega ${Date.now()}`;
    await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: ciudadanoId, categoria_id: categoriaId, asunto });
    const b = await request(app).post('/api/tramites').set(con(personal)).send({ ciudadano_id: ciudadanoId, categoria_id: categoriaId, asunto });
    await request(app).post('/api/predicciones/ejecutar').set(con(admin)).send({ tramite_ids: [b.body.id] });
    const d = await request(app).get(`/api/tramites/${b.body.id}`).set(con(admin));
    expect(d.body.prediccion.es_anomalia).toBe(1);
    expect(d.body.prediccion.motivos_anomalia.join(' ')).toMatch(/duplicado/i);
  });
  it('el backend responde 503 claro si el motor de ML no está disponible', async () => {
    const { entorno } = await import('../src/configuracion/entorno');
    const original = entorno.ml.url;
    entorno.ml.url = 'http://127.0.0.1:1';
    try {
      const r = await request(app).post('/api/predicciones/ejecutar').set(con(admin)).send({ todos_abiertos: true });
      expect(r.status).toBe(503);
      expect(r.body.error).toMatch(/Machine Learning/);
    } finally {
      entorno.ml.url = original;
    }
  });
});

describe('Áreas y personal', () => {
  it('calcula carga laboral por área y trabajador', async () => {
    const r = await request(app).get('/api/areas/carga-laboral').set(con(admin));
    expect(r.status).toBe(200);
    expect(r.body.areas.length).toBeGreaterThanOrEqual(8);
    expect(r.body.trabajadores.length).toBeGreaterThan(0);
  });
  it('crea y edita áreas y trabajadores con validación', async () => {
    const sigla = `T${Math.floor(Math.random() * 9000 + 1000)}`;
    const a = await request(app).post('/api/areas').set(con(admin)).send({ nombre: `Área de prueba ${sigla}`, sigla, capacidad_diaria: 10 });
    expect(a.status).toBe(201);
    expect((await request(app).post('/api/areas').set(con(admin)).send({ nombre: `Área de prueba ${sigla}`, sigla, capacidad_diaria: 10 })).status).toBe(409);
    const w = await request(app).post('/api/areas/trabajadores').set(con(admin)).send({ area_id: a.body.id, nombres: 'Tra', apellidos: 'Bajador', documento_identidad: dniNuevo(), cargo: 'Analista' });
    expect(w.status).toBe(201);
    expect((await request(app).post('/api/areas/trabajadores').set(con(admin)).send({ area_id: a.body.id, nombres: 'Tra', apellidos: 'Bajador', documento_identidad: '12', cargo: 'Analista' })).status).toBe(400);
  });
  it('distribuye trámites sin responsable entre el personal con menor carga', async () => {
    const t = await nuevoTramite();
    await consultar('UPDATE tramites SET trabajador_id = NULL WHERE id = ?', [t.id]);
    const area = (await consultarUno<any>('SELECT area_id FROM tramites WHERE id = ?', [t.id]))!.area_id;
    const r = await request(app).post(`/api/areas/${area}/distribuir`).set(con(admin));
    expect(r.status).toBe(200);
    expect(r.body.asignados).toBeGreaterThan(0);
    expect((await consultarUno<any>('SELECT trabajador_id FROM tramites WHERE id = ?', [t.id]))!.trabajador_id).not.toBeNull();
  });
});

describe('Panel', () => {
  it('los indicadores provienen de la base de datos y son consistentes', async () => {
    const r = await request(app).get('/api/panel/resumen').set(con(admin));
    expect(r.status).toBe(200);
    const k = r.body.tramites.indicadores;
    const real = await consultarUno<any>('SELECT COUNT(*) AS total, SUM(estado = "finalizado") AS fin FROM tramites WHERE anulado = 0');
    expect(k.total_tramites).toBe(Number(real.total));
    expect(k.finalizados).toBe(Number(real.fin));
    expect(k.pendientes + k.en_proceso + k.finalizados).toBe(k.total_tramites);
    expect(r.body.seleccion.indicadores.convocatorias_abiertas).toBeGreaterThanOrEqual(0);
    for (const g of ['por_mes', 'por_estado', 'por_area', 'evolucion_tiempo', 'prioridades']) expect(Array.isArray(r.body.tramites[g])).toBe(true);
  });
  it('cada rol ve solo los bloques que le corresponden', async () => {
    const rrhh = await request(app).get('/api/panel/resumen').set(con(await iniciarSesion(app, 'rrhh@demo.local')));
    expect(rrhh.body.tramites).toBeUndefined();
    expect(rrhh.body.seleccion).toBeDefined();
  });
  it('el calendario devuelve vencimientos y cierres del mes', async () => {
    const hoy = new Date();
    const r = await request(app).get(`/api/panel/calendario?anio=${hoy.getUTCFullYear()}&mes=${hoy.getUTCMonth() + 1}`).set(con(admin));
    expect(r.status).toBe(200);
    expect(Array.isArray(r.body.eventos)).toBe(true);
  });
});
