import PDFDocument from 'pdfkit';
import request from 'supertest';
import { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultarUno } from '../src/configuracion/base_datos';
import { con, correoNuevo, dniNuevo, finalizarEntorno, iniciarSesion, motorMLDisponible, pdfMinimo, prepararEntorno } from './ayudas';

let app: Express;
let rrhh: string;
let evaluador: string;
let admin: string;
let mlListo = false;

function pdfConTexto(lineas: string[]): Promise<Buffer> {
  return new Promise((resolver) => {
    const doc = new PDFDocument();
    const partes: Buffer[] = [];
    doc.on('data', (p: Buffer) => partes.push(p));
    doc.on('end', () => resolver(Buffer.concat(partes)));
    lineas.forEach((l) => doc.text(l));
    doc.text(`Código de prueba ${Math.random()}`);
    doc.end();
  });
}

beforeAll(async () => {
  app = await prepararEntorno();
  rrhh = await iniciarSesion(app, 'rrhh@demo.local');
  evaluador = await iniciarSesion(app, 'evaluador@demo.local');
  admin = await iniciarSesion(app, 'admin.general@demo.local');
  mlListo = await motorMLDisponible();
});
afterAll(finalizarEntorno);

async function convocatoriaPublicada() {
  const c = await request(app).post('/api/convocatorias').set(con(rrhh)).send({
    puesto: 'Analista de sistemas de prueba', descripcion: 'Soporte y desarrollo de aplicaciones web', formacion_requerida: 'Ingeniería de sistemas',
    anios_experiencia_minimos: 2, vacantes: 1, fecha_inicio: '2026-01-01', fecha_cierre: '2030-12-31',
    requisitos: [
      { tipo: 'habilidad', descripcion: 'Python', obligatorio: true, peso: 3 },
      { tipo: 'habilidad', descripcion: 'SQL', obligatorio: false, peso: 2 },
      { tipo: 'formacion', descripcion: 'Ingeniería de sistemas', obligatorio: false, peso: 2 },
    ],
  });
  expect(c.status).toBe(201);
  const p = await request(app).post(`/api/convocatorias/${c.body.id}/publicar`).set(con(rrhh));
  expect(p.status).toBe(200);
  return c.body.id as number;
}

async function postulanteCon(convocatoriaId: number, lineas: string[]) {
  const alta = await request(app).post('/api/postulantes').set(con(rrhh)).send({ tipo_documento: 'DNI', numero_documento: dniNuevo(), nombres: 'Rosa', apellidos: 'Pruebas', correo: correoNuevo('rosa'), consentimiento_datos: true });
  expect(alta.status).toBe(201);
  const buf = await pdfConTexto(lineas);
  const r = await request(app).post('/api/postulantes/curriculos').set(con(rrhh)).field('postulante_id', String(alta.body.id)).field('convocatoria_id', String(convocatoriaId)).attach('archivo', buf, { filename: 'cv.pdf', contentType: 'application/pdf' });
  return { alta, carga: r };
}

describe('Convocatorias', () => {
  it('exige fechas coherentes y permisos de gestión', async () => {
    const mal = await request(app).post('/api/convocatorias').set(con(rrhh)).send({ puesto: 'Puesto', anios_experiencia_minimos: 0, vacantes: 1, fecha_inicio: '2026-05-01', fecha_cierre: '2026-01-01', requisitos: [] });
    expect(mal.status).toBe(400);
    const sinPermiso = await request(app).post('/api/convocatorias').set(con(evaluador)).send({ puesto: 'Puesto', anios_experiencia_minimos: 0, vacantes: 1, fecha_inicio: '2026-01-01', fecha_cierre: '2026-02-01', requisitos: [] });
    expect(sinPermiso.status).toBe(403);
  });

  it('crea en borrador, no aparece en lo público hasta publicarse y se puede cerrar', async () => {
    const c = await request(app).post('/api/convocatorias').set(con(rrhh)).send({ puesto: 'Puesto público de prueba', anios_experiencia_minimos: 0, vacantes: 1, fecha_inicio: '2026-01-01', fecha_cierre: '2030-12-31', requisitos: [{ tipo: 'habilidad', descripcion: 'Excel', obligatorio: false, peso: 1 }] });
    expect(c.status).toBe(201);
    const antes = await request(app).get('/api/publico/convocatorias');
    expect(antes.body.some((x: any) => x.id === c.body.id)).toBe(false);
    expect((await request(app).post(`/api/convocatorias/${c.body.id}/publicar`).set(con(rrhh))).status).toBe(200);
    const despues = await request(app).get('/api/publico/convocatorias');
    expect(despues.body.some((x: any) => x.id === c.body.id)).toBe(true);
    expect((await request(app).post(`/api/convocatorias/${c.body.id}/cerrar`).set(con(rrhh))).status).toBe(200);
    const cerrada = await request(app).get('/api/publico/convocatorias');
    expect(cerrada.body.some((x: any) => x.id === c.body.id)).toBe(false);
  });
});

describe('Postulantes y currículos', () => {
  it('rechaza postulantes sin consentimiento de datos personales', async () => {
    const r = await request(app).post('/api/postulantes').set(con(rrhh)).send({ tipo_documento: 'DNI', numero_documento: dniNuevo(), nombres: 'Sin', apellidos: 'Consentimiento', correo: correoNuevo('sc'), consentimiento_datos: false });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  });

  it('rechaza archivos cuyo contenido no coincide con su extensión', async () => {
    const id = await convocatoriaPublicada();
    const alta = await request(app).post('/api/postulantes').set(con(rrhh)).send({ tipo_documento: 'DNI', numero_documento: dniNuevo(), nombres: 'Mala', apellidos: 'Firma', correo: correoNuevo('mf'), consentimiento_datos: true });
    const r = await request(app).post('/api/postulantes/curriculos').set(con(rrhh)).field('postulante_id', String(alta.body.id)).field('convocatoria_id', String(id)).attach('archivo', Buffer.from('MZ ejecutable disfrazado'), { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(400);
  });

  it('el evaluador sin permiso de gestión no puede cargar currículos', async () => {
    const id = await convocatoriaPublicada();
    const r = await request(app).post('/api/postulantes/curriculos').set(con(evaluador)).field('postulante_id', '1').field('convocatoria_id', String(id)).attach('archivo', pdfMinimo('cv'), { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(403);
  });
});

describe('Selección de currículos (apoyo, no decisión)', () => {
  it('evalúa con TF-IDF y requisitos; el porcentaje no es probabilidad de contratación', async (ctx) => {
    if (!mlListo) return ctx.skip();
    const conv = await convocatoriaPublicada();
    const fuerte = await postulanteCon(conv, ['Ingeniero de sistemas titulado', 'Experiencia: 2019 - 2025 desarrollador de software', 'Habilidades: Python, SQL, Django, FastAPI, Git']);
    const debil = await postulanteCon(conv, ['Técnico en cocina', 'Experiencia: 2024 - 2025 ayudante de cocina', 'Habilidades: atención al cliente']);
    expect(fuerte.carga.status).toBe(201);
    const analisis = await request(app).post(`/api/seleccion/convocatorias/${conv}/analizar`).set(con(rrhh));
    expect(analisis.status).toBe(200);
    const res = await request(app).get(`/api/seleccion/convocatorias/${conv}/resultados`).set(con(rrhh));
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toMatch(/probabilidad de contrataci/i);
    const filas = res.body.datos as any[];
    expect(filas.length).toBe(2);
    expect(Number(filas[0].porcentaje_coincidencia)).toBeGreaterThan(Number(filas[1].porcentaje_coincidencia));
    expect(Number(filas[0].porcentaje_coincidencia)).toBeLessThanOrEqual(100);
    expect(fuerte.alta.body.id).toBeTruthy();
    expect(debil.alta.body.id).toBeTruthy();
  });

  it('exige evaluación humana antes de preseleccionar y registra la decisión', async (ctx) => {
    if (!mlListo) return ctx.skip();
    const conv = await convocatoriaPublicada();
    await postulanteCon(conv, ['Ingeniero de sistemas', 'Habilidades: Python, SQL']);
    const lista = await request(app).get(`/api/convocatorias/${conv}/postulaciones`).set(con(rrhh));
    const idPost = lista.body[0].id;
    for (const e of ['en_revision', 'en_evaluacion']) expect((await request(app).put(`/api/seleccion/postulaciones/${idPost}/estado`).set(con(rrhh)).send({ estado: e })).status).toBe(200);
    const sinEvaluacion = await request(app).put(`/api/seleccion/postulaciones/${idPost}/estado`).set(con(rrhh)).send({ estado: 'preseleccionado' });
    expect(sinEvaluacion.status).toBe(400);
    expect(sinEvaluacion.body.error).toMatch(/evaluaci/i);
    const ev = await request(app).post(`/api/seleccion/postulaciones/${idPost}/evaluaciones`).set(con(evaluador)).send({ puntaje: 80, recomendacion: 'avanza', observaciones: 'Cumple con los requisitos técnicos del puesto' });
    expect(ev.status).toBe(201);
    const ok = await request(app).put(`/api/seleccion/postulaciones/${idPost}/estado`).set(con(rrhh)).send({ estado: 'preseleccionado' });
    expect(ok.status).toBe(200);
    const h = await consultarUno<{ n: number }>('SELECT COUNT(*) AS n FROM historial_seleccion WHERE postulacion_id = ?', [idPost]);
    expect(h!.n).toBeGreaterThanOrEqual(2);
  });

  it('el evaluador puede evaluar pero no decidir estados', async () => {
    const lista = await request(app).get('/api/seleccion/panel').set(con(evaluador));
    expect(lista.status).toBe(200);
    const r = await request(app).put('/api/seleccion/postulaciones/1/estado').set(con(evaluador)).send({ estado: 'seleccionado' });
    expect(r.status).toBe(403);
  });

  it('los atributos personales no alteran la evaluación (mismo texto, distinto género y edad declarados)', async (ctx) => {
    if (!mlListo) return ctx.skip();
    const conv = await convocatoriaPublicada();
    const base = ['Ingeniero de sistemas', 'Experiencia: 2020 - 2025 desarrollador', 'Habilidades: Python, SQL'];
    await postulanteCon(conv, [...base, 'Sexo: femenino. Edad: 24 años. Estado civil: soltera']);
    await postulanteCon(conv, [...base, 'Sexo: masculino. Edad: 58 años. Estado civil: casado']);
    await request(app).post(`/api/seleccion/convocatorias/${conv}/analizar`).set(con(rrhh));
    const res = await request(app).get(`/api/seleccion/convocatorias/${conv}/resultados`).set(con(rrhh));
    const [a, b] = res.body.datos.map((x: any) => Number(x.porcentaje_coincidencia));
    expect(Math.abs(a - b)).toBeLessThanOrEqual(5);
  });
});

describe('Portal del ciudadano', () => {
  it('presenta un trámite y solo ve los propios', async () => {
    const ciudadano = await iniciarSesion(app, 'ciudadano@demo.local');
    const cat = await consultarUno<{ id: number }>('SELECT id FROM categorias_tramites WHERE activa = 1 LIMIT 1');
    const r = await request(app).post('/api/portal/tramites').set(con(ciudadano)).send({ categoria_id: cat!.id, asunto: 'Solicitud desde el portal ciudadano', descripcion: 'Prueba automatizada' });
    expect(r.status).toBe(201);
    const lista = await request(app).get('/api/portal/tramites').set(con(ciudadano));
    expect(lista.body.some((t: any) => t.id === r.body.id)).toBe(true);
    const ajeno = await consultarUno<{ id: number }>('SELECT t.id FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id LEFT JOIN usuarios u ON u.id = c.usuario_id WHERE u.correo IS NULL OR u.correo <> ? LIMIT 1', ['ciudadano@demo.local']);
    const vista = await request(app).get(`/api/portal/tramites/${ajeno!.id}`).set(con(ciudadano));
    expect(vista.status).toBe(404);
  });

  it('un ciudadano no accede a rutas internas ni de postulantes', async () => {
    const ciudadano = await iniciarSesion(app, 'ciudadano@demo.local');
    expect((await request(app).get('/api/tramites').set(con(ciudadano))).status).toBe(403);
    expect((await request(app).get('/api/auditoria').set(con(ciudadano))).status).toBe(403);
    expect((await request(app).get('/api/portal-postulante/postulaciones').set(con(ciudadano))).status).toBe(403);
  });

  it('el postulante ve solo sus postulaciones y no entra a los trámites del ciudadano', async () => {
    const postulante = await iniciarSesion(app, 'postulante@demo.local');
    expect((await request(app).get('/api/portal-postulante/postulaciones').set(con(postulante))).status).toBe(200);
    expect((await request(app).get('/api/portal/tramites').set(con(postulante))).status).toBe(403);
  });

  it('exige sesión para el portal', async () => {
    expect((await request(app).get('/api/portal/tramites')).status).toBe(401);
  });
});

describe('Endpoints públicos', () => {
  it('el seguimiento exige código y documento del titular', async () => {
    const t = await consultarUno<{ codigo_seguimiento: string; numero_documento: string }>('SELECT t.codigo_seguimiento, c.numero_documento FROM tramites t JOIN ciudadanos c ON c.id = t.ciudadano_id LIMIT 1');
    const sinDoc = await request(app).get(`/api/publico/seguimiento/${t!.codigo_seguimiento}`);
    expect(sinDoc.status).toBe(400);
    const mal = await request(app).get(`/api/publico/seguimiento/${t!.codigo_seguimiento}`).query({ documento: '00000000' });
    expect(mal.status).toBe(404);
    const bien = await request(app).get(`/api/publico/seguimiento/${t!.codigo_seguimiento}`).query({ documento: t!.numero_documento });
    expect(bien.status).toBe(200);
    expect(JSON.stringify(bien.body)).not.toContain(t!.numero_documento);
  });

  it('los indicadores públicos son agregados y no exponen datos personales', async () => {
    const r = await request(app).get('/api/publico/indicadores');
    expect(r.status).toBe(200);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toMatch(/numero_documento|correo|telefono|apellidos/);
    expect(r.body.tramites.total).toBeGreaterThan(0);
  });

  it('el asistente responde con reglas y reconoce cuando no tiene información', async () => {
    const ok = await request(app).post('/api/publico/chatbot').send({ mensaje: 'Quiero consultar mi trámite' });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.respuesta).toBe('string');
    const raro = await request(app).post('/api/publico/chatbot').send({ mensaje: 'xqzv wplk' });
    expect(raro.status).toBe(200);
    expect(raro.body.respuesta).toMatch(/no (cuento|tengo|encontr)/i);
  });
});

describe('Reportes', () => {
  it('lista el catálogo según el rol y exporta PDF y Excel válidos', async () => {
    const cat = await request(app).get('/api/reportes').set(con(admin));
    expect(cat.status).toBe(200);
    const clave = cat.body[0].clave;
    const pdf = await request(app).get(`/api/reportes/${clave}`).query({ formato: 'pdf' }).set(con(admin)).buffer(true).parse((res, cb) => { const d: Buffer[] = []; res.on('data', (x: Buffer) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); });
    expect(pdf.status).toBe(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const xlsx = await request(app).get(`/api/reportes/${clave}`).query({ formato: 'xlsx' }).set(con(admin)).buffer(true).parse((res, cb) => { const d: Buffer[] = []; res.on('data', (x: Buffer) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); });
    expect(xlsx.status).toBe(200);
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });

  it('enmascara los documentos de identidad en los reportes y rechaza reportes inexistentes', async () => {
    const r = await request(app).get('/api/reportes/tramites_listado').set(con(admin));
    if (r.status === 200 && r.body.datos?.length) {
      const doc = r.body.datos[0].documento ?? r.body.datos[0].numero_documento;
      if (doc) expect(String(doc)).toMatch(/\*/);
    }
    expect((await request(app).get('/api/reportes/no_existe').set(con(admin))).status).toBe(404);
  });

  it('un ciudadano no puede pedir reportes', async () => {
    const c = await iniciarSesion(app, 'ciudadano@demo.local');
    expect((await request(app).get('/api/reportes').set(con(c))).status).toBe(403);
  });
});
