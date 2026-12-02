/**
 * Datos de demostración de Municipalidad de Yau.
 * TODOS los registros creados aquí son SINTÉTICOS (es_sintetico = 1): nombres, documentos y trámites ficticios.
 * No representan información oficial de ninguna municipalidad.
 */
import PDFDocument from "pdfkit";
import { crearDocumentoPdf } from "./pdf";
import {
  cerrarPool,
  consultar,
  consultarUno,
  ejecutar,
} from "../configuracion/base_datos";
import { entorno } from "../configuracion/entorno";
import { hashearContrasena } from "../servicios/autenticacion.servicio";
import { guardarArchivo, sha256 } from "./archivos";
import {
  aFechaSql,
  formatearCodigoConvocatoria,
  formatearCodigoTramite,
  generarCodigoSeguimiento,
  sumarDias,
} from "./codigos";
import { registrarCurriculo } from "../servicios/seleccion.servicio";
import { notificar } from "../servicios/notificaciones.servicio";
import { ml } from "../servicios/ml.cliente";
import { registrarModelosEntrenados } from "../controladores/predicciones.controlador";
import { ejecutarPredicciones } from "../servicios/tramites.servicio";
import {
  analizarConvocatoria,
  procesarCurriculo,
} from "../servicios/seleccion.servicio";

// Generador pseudoaleatorio determinista: la demostración es reproducible.
function mulberry32(semilla: number) {
  let a = semilla;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = mulberry32(2026);
const entre = (min: number, max: number) => min + azar() * (max - min);
const enteroEntre = (min: number, max: number) =>
  Math.floor(entre(min, max + 1));
const elegir = <T>(lista: T[]): T => lista[Math.floor(azar() * lista.length)];
const normal = () =>
  Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());

const NOMBRES = [
  "Luis",
  "María",
  "Carlos",
  "Rosa",
  "Jorge",
  "Ana",
  "Pedro",
  "Carmen",
  "Miguel",
  "Lucía",
  "Juan",
  "Elena",
  "Víctor",
  "Sofía",
  "Raúl",
  "Patricia",
  "Diego",
  "Gabriela",
  "Hugo",
  "Milagros",
];
const APELLIDOS = [
  "Quispe",
  "Huamán",
  "Flores",
  "Rojas",
  "Mamani",
  "Torres",
  "Vargas",
  "Castillo",
  "Ramos",
  "Chávez",
  "Mendoza",
  "Paredes",
  "Salazar",
  "Cruz",
  "Rivera",
  "Gutiérrez",
  "Poma",
  "Condori",
  "Ríos",
  "Medina",
];
const ASUNTOS: Record<string, string[]> = {
  default: [
    "Solicitud de atención",
    "Pedido de trámite regular",
    "Requerimiento ciudadano",
  ],
};

let contadorDocumento = 70000000;
const documentoSintetico = () => String(contadorDocumento++); // rango reservado de la demostración

async function crearPdfViejo(
  lineas: string[],
  titulo?: string,
): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const trozos: Buffer[] = [];
    doc.on("data", (t) => trozos.push(t));
    doc.on("end", () => resolver(Buffer.concat(trozos)));
    doc.on("error", rechazar);
    if (titulo) doc.fontSize(14).text(titulo).moveDown();
    doc.fontSize(11);
    for (const l of lineas) doc.text(l);
    doc.end();
  });
}

const INSTITUCION = "Municipalidad de Yau";
function crearPdf(
  lineas: string[],
  titulo?: string,
  subtitulo?: string,
): Promise<Buffer> {
  return crearDocumentoPdf({
    institucion: INSTITUCION,
    titulo: titulo ?? "Documento",
    subtitulo,
    lineas,
  });
}
void crearPdfViejo;

// ---------------------------------------------------------------------
// Perfiles de currículos sintéticos
// ---------------------------------------------------------------------
interface PerfilCv {
  etiqueta: string;
  perfil: string;
  formacion: string[];
  aniosExperiencia: number;
  cargos: string[];
  habilidades: string[];
  cursos: string[];
  idiomas: string[];
}

const PERFILES: Record<string, PerfilCv> = {
  mesa_fuerte: {
    etiqueta: "Asistente administrativo - perfil alto",
    perfil:
      "Profesional en administración con experiencia en atención al público, mesa de partes y gestión documental en entidades públicas.",
    formacion: [
      "Bachiller en Administración de Empresas - Universidad Nacional (sintética)",
    ],
    aniosExperiencia: 6,
    cargos: ["Asistente de Mesa de Partes", "Auxiliar administrativo"],
    habilidades: [
      "Microsoft Excel",
      "Microsoft Word",
      "Atención al ciudadano",
      "Gestión documental",
      "Redacción administrativa",
      "Trabajo en equipo",
    ],
    cursos: [
      "Curso de Gestión documental y archivo - 40 horas",
      "Taller de Atención al ciudadano",
    ],
    idiomas: ["Inglés nivel intermedio"],
  },
  mesa_medio: {
    etiqueta: "Asistente administrativo - perfil medio",
    perfil: "Técnico con experiencia en soporte administrativo y digitación.",
    formacion: [
      "Técnico en Computación e Informática - Instituto Superior (sintético)",
    ],
    aniosExperiencia: 2,
    cargos: ["Digitador", "Asistente administrativo"],
    habilidades: ["Microsoft Word", "Microsoft Excel", "Comunicación efectiva"],
    cursos: ["Curso de Ofimática"],
    idiomas: [],
  },
  mesa_debil: {
    etiqueta: "Asistente administrativo - perfil bajo",
    perfil:
      "Persona con experiencia en ventas minoristas interesada en el sector público.",
    formacion: ["Secundaria completa"],
    aniosExperiencia: 1,
    cargos: ["Vendedor de tienda"],
    habilidades: ["Trabajo en equipo"],
    cursos: [],
    idiomas: [],
  },
  ti_fuerte: {
    etiqueta: "Soporte TI - perfil alto",
    perfil:
      "Ingeniero de sistemas con experiencia en soporte técnico, bases de datos y desarrollo de aplicaciones.",
    formacion: [
      "Ingeniero de Sistemas e Informática - Universidad Nacional (sintética)",
    ],
    aniosExperiencia: 7,
    cargos: ["Analista de soporte técnico", "Desarrollador de aplicaciones"],
    habilidades: [
      "SQL",
      "Python",
      "Redes",
      "Soporte técnico",
      "JavaScript",
      "Análisis de datos",
      "Resolución de problemas",
    ],
    cursos: ["Certificación en administración de redes - 120 horas"],
    idiomas: ["Inglés nivel avanzado"],
  },
  ti_medio: {
    etiqueta: "Soporte TI - perfil medio",
    perfil:
      "Técnico en informática con experiencia en mantenimiento de equipos y redes pequeñas.",
    formacion: [
      "Técnico en Computación e Informática - Instituto Superior (sintético)",
    ],
    aniosExperiencia: 3,
    cargos: ["Técnico de soporte"],
    habilidades: ["Soporte técnico", "Redes", "Microsoft Office"],
    cursos: ["Curso de redes básicas"],
    idiomas: ["Inglés nivel básico"],
  },
  obras_fuerte: {
    etiqueta: "Inspector de obras - perfil alto",
    perfil:
      "Ingeniero civil con experiencia en supervisión de obras públicas, topografía y elaboración de planos.",
    formacion: ["Ingeniero Civil - Universidad Nacional (sintética)"],
    aniosExperiencia: 8,
    cargos: ["Supervisor de obras", "Residente de obra"],
    habilidades: [
      "AutoCAD",
      "Supervisión de obras",
      "Topografía",
      "Gestión de proyectos",
      "Contrataciones del Estado",
      "Liderazgo",
    ],
    cursos: ["Diplomado en Contrataciones del Estado"],
    idiomas: [],
  },
  obras_medio: {
    etiqueta: "Inspector de obras - perfil medio",
    perfil: "Bachiller en ingeniería civil con experiencia en obras privadas.",
    formacion: [
      "Bachiller en Ingeniería Civil - Universidad Privada (sintética)",
    ],
    aniosExperiencia: 3,
    cargos: ["Asistente de obra"],
    habilidades: ["AutoCAD", "Topografía"],
    cursos: [],
    idiomas: [],
  },
};

function textoCurriculo(nombre: string, p: PerfilCv): string[] {
  const anio = new Date().getUTCFullYear();
  const fin = anio;
  const inicio = fin - p.aniosExperiencia;
  const mitad = Math.max(inicio + 1, Math.floor((inicio + fin) / 2));
  const experiencia =
    p.cargos.length > 1
      ? [
          `${inicio} - ${mitad}: ${p.cargos[0]} (entidad pública)`,
          `${mitad + 1} - actualidad: ${p.cargos[1]} (empresa privada)`,
        ]
      : [`${inicio} - actualidad: ${p.cargos[0]} (entidad pública)`];
  return [
    `CURRICULUM VITAE - ${nombre}`,
    "",
    "PERFIL PROFESIONAL",
    p.perfil,
    "",
    "FORMACIÓN ACADÉMICA",
    ...p.formacion,
    "",
    "EXPERIENCIA LABORAL",
    ...experiencia,
    `Total: ${p.aniosExperiencia} años de experiencia`,
    "",
    "CONOCIMIENTOS Y HABILIDADES",
    ...p.habilidades.map((h) => `- ${h}`),
    "",
    "CURSOS Y CERTIFICACIONES",
    ...(p.cursos.length ? p.cursos : ["- Ninguno"]),
    "",
    "IDIOMAS",
    ...(p.idiomas.length ? p.idiomas : ["- Español (nativo)"]),
  ];
}

// ---------------------------------------------------------------------
// Siembra principal
// ---------------------------------------------------------------------
async function obtenerId(sql: string, params: unknown[] = []): Promise<number> {
  const f = await consultarUno<{ id: number }>(sql, params);
  if (!f) throw new Error(`Dato de catálogo no encontrado: ${sql}`);
  return f.id;
}

async function crearUsuarioDemo(
  correo: string,
  nombres: string,
  apellidos: string,
  rol: string,
): Promise<number> {
  const existente = await consultarUno<{ id: number }>(
    "SELECT id FROM usuarios WHERE correo = ?",
    [correo],
  );
  if (existente) return existente.id;
  const hash = await hashearContrasena(entorno.demostracion.contrasenaDemo);
  const r = await ejecutar(
    "INSERT INTO usuarios (correo, contrasena_hash, nombres, apellidos, es_sintetico) VALUES (?, ?, ?, ?, 1)",
    [correo, hash, nombres, apellidos],
  );
  await ejecutar(
    "INSERT INTO usuarios_roles (usuario_id, rol_id) SELECT ?, id FROM roles WHERE codigo = ?",
    [r.insertId, rol],
  );
  return r.insertId;
}

export const USUARIOS_DEMO = [
  {
    correo: "admin.general@demo.local",
    rol: "administrador_general",
    nombres: "RIDER",
    apellidos: "Administrador General",
  },
  {
    correo: "admin.municipal@demo.local",
    rol: "administrador_municipal",
    nombres: "Manuel",
    apellidos: "Administrador Municipal",
  },
  {
    correo: "jefe.obras@demo.local",
    rol: "jefe_area",
    nombres: "Jorge",
    apellidos: "Jefe de Obras",
  },
  {
    correo: "personal.admin@demo.local",
    rol: "personal_administrativo",
    nombres: "Paola",
    apellidos: "Personal Administrativo",
  },
  {
    correo: "especialista@demo.local",
    rol: "especialista_tramites",
    nombres: "Esteban",
    apellidos: "Especialista Rentas",
  },
  {
    correo: "rrhh@demo.local",
    rol: "responsable_rrhh",
    nombres: "Rebeca",
    apellidos: "Responsable RRHH",
  },
  {
    correo: "evaluador@demo.local",
    rol: "evaluador_curriculos",
    nombres: "Elías",
    apellidos: "Evaluador de Currículos",
  },
  {
    correo: "ciudadano@demo.local",
    rol: "ciudadano",
    nombres: "Cecilia",
    apellidos: "Ciudadana Quispe",
  },
  {
    correo: "postulante@demo.local",
    rol: "postulante",
    nombres: "Pablo",
    apellidos: "Postulante Ramos",
  },
];

export async function sembrarDemostracion(): Promise<void> {
  const marca = await consultarUno<{ valor: string }>(
    "SELECT valor FROM configuracion WHERE clave = 'demo.sembrado'",
  );
  if (marca) {
    console.log("[demo] los datos de demostración ya fueron sembrados");
    return;
  }
  console.log("[demo] sembrando datos SINTÉTICOS de demostración...");
  const ahora = new Date();

  // 1. Usuarios
  const ids: Record<string, number> = {};
  for (const u of USUARIOS_DEMO)
    ids[u.correo] = await crearUsuarioDemo(
      u.correo,
      u.nombres,
      u.apellidos,
      u.rol,
    );

  // 2. Personal por área (ficticio)
  const areas = await consultar<{ id: number; sigla: string; nombre: string }>(
    "SELECT id, sigla, nombre FROM areas ORDER BY id",
  );
  const cargos = ["Especialista", "Asistente administrativo", "Técnico"];
  for (const a of areas) {
    for (let i = 0; i < 3; i++) {
      const nombres = elegir(NOMBRES);
      const apellidos = `${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`;
      const dni = documentoSintetico();
      let usuarioId: number | null = null;
      if (a.sigla === "ODU" && i === 0)
        usuarioId = ids["jefe.obras@demo.local"];
      if (a.sigla === "MDP" && i === 0)
        usuarioId = ids["personal.admin@demo.local"];
      if (a.sigla === "RTR" && i === 0)
        usuarioId = ids["especialista@demo.local"];
      await ejecutar(
        "INSERT INTO trabajadores (usuario_id, area_id, nombres, apellidos, documento_identidad, cargo, correo) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          usuarioId,
          a.id,
          nombres,
          apellidos,
          dni,
          `${cargos[i]} (demo)`,
          `${nombres.toLowerCase()}.${dni}@demo.local`,
        ],
      );
    }
  }
  await ejecutar("UPDATE areas SET jefe_usuario_id = ? WHERE sigla = ?", [
    ids["jefe.obras@demo.local"],
    "ODU",
  ]);

  // 3. Ciudadanos
  const ciudadanosIds: number[] = [];
  const dniCiudadanaDemo = documentoSintetico();
  const rc = await ejecutar(
    `INSERT INTO ciudadanos (usuario_id, tipo_documento, numero_documento, nombres, apellidos, correo, telefono, consentimiento_datos, fecha_consentimiento, es_sintetico)
     VALUES (?, 'DNI', ?, 'Cecilia', 'Ciudadana Quispe', 'ciudadano@demo.local', '900000001', 1, UTC_TIMESTAMP(), 1)`,
    [ids["ciudadano@demo.local"], dniCiudadanaDemo],
  );
  ciudadanosIds.push(rc.insertId);
  for (let i = 0; i < 70; i++) {
    const dni = documentoSintetico();
    const nombres = elegir(NOMBRES);
    const apellidos = `${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`;
    const r = await ejecutar(
      `INSERT INTO ciudadanos (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, consentimiento_datos, fecha_consentimiento, es_sintetico)
       VALUES ('DNI', ?, ?, ?, ?, ?, 1, UTC_TIMESTAMP(), 1)`,
      [
        dni,
        nombres,
        apellidos,
        `ciudadano.${dni}@demo.local`,
        `9${String(enteroEntre(10000000, 99999999))}`,
      ],
    );
    ciudadanosIds.push(r.insertId);
  }

  // 4. Documento base de demostración (un único archivo reutilizado por los trámites sintéticos)
  const lineasBase = [
    "SOLICITUD DE TRÁMITE",
    "El administrado presenta su solicitud ante la Mesa de Partes de la Municipalidad de Yau y adjunta la documentación requerida para su evaluación.",
    "",
    "DOCUMENTACIÓN ADJUNTA",
    "Anexo con los documentos de sustento.",
    "Constancia de recepción de la solicitud.",
    "",
    "OBSERVACIONES",
    "La solicitud será evaluada por el área competente dentro del plazo establecido para el procedimiento.",
  ];
  const pdfBase = await crearPdf(
    lineasBase,
    "Solicitud de trámite administrativo",
    "Mesa de Partes",
  );
  const nombrePdfBase = guardarArchivo("documentos", pdfBase, "pdf");
  const hashPdfBase = sha256(pdfBase);
  const textoPdfBase = lineasBase.join(" ").replace(/\s+/g, " ").trim();

  // 5. Trámites históricos (finalizados) generados cronológicamente con carga de trabajo coherente
  const categorias = await consultar<any>(
    "SELECT id, nombre, area_id, plazo_dias, complejidad_base, documentos_requeridos FROM categorias_tramites",
  );
  const trabajadoresPorArea = new Map<number, number[]>();
  for (const w of await consultar<{ id: number; area_id: number }>(
    "SELECT id, area_id FROM trabajadores",
  )) {
    trabajadoresPorArea.set(w.area_id, [
      ...(trabajadoresPorArea.get(w.area_id) ?? []),
      w.id,
    ]);
  }
  interface Gen {
    categoria: any;
    registro: Date;
    fin: Date | null;
    ciudadano: number;
    complejidad: number;
    documentos: number;
    anomalo: boolean;
  }
  const generados: Gen[] = [];
  const N_HISTORICOS = 340;
  const registros = Array.from({ length: N_HISTORICOS }, () =>
    sumarDias(ahora, -enteroEntre(25, 365) - azar()),
  ).sort((a, b) => a.getTime() - b.getTime());
  for (const registro of registros) {
    const categoria = elegir(categorias);
    const complejidad = Math.min(
      5,
      Math.max(1, categoria.complejidad_base + enteroEntre(-1, 1)),
    );
    const documentos = Math.max(
      1,
      categoria.documentos_requeridos + enteroEntre(-1, 2),
    );
    const carga = generados.filter(
      (g) =>
        g.categoria.area_id === categoria.area_id &&
        g.fin &&
        g.fin > registro &&
        g.registro <= registro,
    ).length;
    const esperado =
      categoria.plazo_dias *
      (0.3 + 0.1 * complejidad) *
      (1 + 0.04 * carga) *
      (1 + 0.03 * Math.max(0, documentos - 2));
    const anomalo = azar() < 0.025;
    const duracion = Math.max(
      1,
      esperado * Math.exp(0.22 * normal()) * (anomalo ? entre(3, 4.5) : 1),
    );
    generados.push({
      categoria,
      registro,
      fin: sumarDias(registro, duracion),
      ciudadano: elegir(ciudadanosIds),
      complejidad,
      documentos,
      anomalo,
    });
  }

  const estadosFin: ("aprobado" | "rechazado")[] = [];
  for (const g of generados) {
    const resultado = azar() < 0.12 ? "rechazado" : "aprobado";
    estadosFin.push(resultado);
    const trabajador = elegir(
      trabajadoresPorArea.get(g.categoria.area_id) ?? [null as any],
    );
    const prioridad = elegir(["baja", "media", "media", "alta", "critica"]);
    const asunto = g.categoria.nombre;
    const r = await ejecutar(
      `INSERT INTO tramites (codigo, codigo_seguimiento, ciudadano_id, categoria_id, area_id, trabajador_id, asunto, descripcion, estado, prioridad, complejidad,
                             fecha_registro, fecha_limite, fecha_finalizacion, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'finalizado', ?, ?, ?, ?, ?, 1)`,
      [
        `TMP-${generarCodigoSeguimiento()}`,
        generarCodigoSeguimiento(),
        g.ciudadano,
        g.categoria.id,
        g.categoria.area_id,
        trabajador ?? null,
        asunto,
        "Solicitud atendida y finalizada.",
        prioridad,
        g.complejidad,
        g.registro,
        aFechaSql(sumarDias(g.registro, g.categoria.plazo_dias)),
        g.fin,
      ],
    );
    await ejecutar("UPDATE tramites SET codigo = ? WHERE id = ?", [
      formatearCodigoTramite(r.insertId, g.registro),
      r.insertId,
    ]);
    const dur = g.fin!.getTime() - g.registro.getTime();
    const hitos: [string | null, string, number][] = [
      [null, "registrado", 0],
      ["registrado", "en_evaluacion", 0.1],
      ["en_evaluacion", resultado, 0.9],
      [resultado, "finalizado", 1],
    ];
    for (const [ant, nuevo, f] of hitos) {
      await ejecutar(
        "INSERT INTO historial_tramites (tramite_id, accion, estado_anterior, estado_nuevo, detalle, fecha) VALUES (?, ?, ?, ?, ?, ?)",
        [
          r.insertId,
          ant ? "cambio_estado" : "registro",
          ant,
          nuevo,
          "Registro histórico sintético",
          new Date(g.registro.getTime() + dur * f),
        ],
      );
    }
    for (let d = 0; d < g.documentos; d++) {
      await ejecutar(
        `INSERT INTO documentos (tramite_id, tipo_documento, nombre_original, nombre_almacenado, mime, tamano_bytes, hash_sha256, texto_extraido, es_sintetico, creado_en)
         VALUES (?, 'sin_clasificar', ?, ?, 'application/pdf', ?, ?, ?, 1, ?)`,
        [
          r.insertId,
          `documento-demo-${d + 1}.pdf`,
          nombrePdfBase,
          pdfBase.length,
          hashPdfBase,
          textoPdfBase,
          g.registro,
        ],
      );
    }
  }

  // 6. Trámites abiertos en distintos estados (incluye vencidos, duplicados y casos para el motor de anomalías)
  const estadosAbiertos = [
    "registrado",
    "pendiente_revision",
    "en_evaluacion",
    "en_evaluacion",
    "observado",
    "pendiente_subsanacion",
    "aprobado",
  ] as const;
  const abiertos: { id: number; estado: string; registro: Date }[] = [];
  for (let i = 0; i < 48; i++) {
    const categoria = elegir(categorias);
    // ~85 % de los trámites abiertos están dentro de plazo y ~15 % vencidos (distribución realista para la demostración).
    const vencido = azar() < 0.15;
    const registro = sumarDias(
      ahora,
      -(vencido
        ? categoria.plazo_dias + enteroEntre(2, 15)
        : enteroEntre(1, Math.max(2, Math.floor(categoria.plazo_dias * 0.9)))),
    );
    const estado = elegir([...estadosAbiertos]);
    const trabajador = elegir(
      trabajadoresPorArea.get(categoria.area_id) ?? [null as any],
    );
    const r = await ejecutar(
      `INSERT INTO tramites (codigo, codigo_seguimiento, ciudadano_id, categoria_id, area_id, trabajador_id, asunto, descripcion, estado, prioridad, complejidad, fecha_registro, fecha_limite, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'media', ?, ?, ?, 1)`,
      [
        `TMP-${generarCodigoSeguimiento()}`,
        generarCodigoSeguimiento(),
        elegir(ciudadanosIds),
        categoria.id,
        categoria.area_id,
        trabajador ?? null,
        categoria.nombre,
        "Solicitud en proceso de atención.",
        estado,
        Math.min(
          5,
          Math.max(1, categoria.complejidad_base + enteroEntre(-1, 1)),
        ),
        registro,
        aFechaSql(sumarDias(registro, categoria.plazo_dias)),
      ],
    );
    await ejecutar("UPDATE tramites SET codigo = ? WHERE id = ?", [
      formatearCodigoTramite(r.insertId, registro),
      r.insertId,
    ]);
    await ejecutar(
      "INSERT INTO historial_tramites (tramite_id, accion, estado_nuevo, detalle, fecha) VALUES (?, 'registro', 'registrado', 'Registro sintético', ?)",
      [r.insertId, registro],
    );
    if (estado !== "registrado")
      await ejecutar(
        "INSERT INTO historial_tramites (tramite_id, accion, estado_anterior, estado_nuevo, detalle, fecha) VALUES (?, ?, ?, ?, ?, ?)",
        [
          r.insertId,
          "cambio_estado",
          "registrado",
          estado,
          "Cambio de estado sintético",
          sumarDias(registro, 1),
        ],
      );
    for (let d = 0; d < Math.max(1, categoria.documentos_requeridos - 1); d++) {
      await ejecutar(
        `INSERT INTO documentos (tramite_id, tipo_documento, nombre_original, nombre_almacenado, mime, tamano_bytes, hash_sha256, texto_extraido, es_sintetico, creado_en)
        VALUES (?, 'sin_clasificar', ?, ?, 'application/pdf', ?, ?, ?, 1, ?)`,
        [
          r.insertId,
          `documento-demo-${d + 1}.pdf`,
          nombrePdfBase,
          pdfBase.length,
          hashPdfBase,
          textoPdfBase,
          registro,
        ],
      );
    }
    abiertos.push({ id: r.insertId, estado, registro });
  }
  // Duplicado deliberado (mismo ciudadano, categoría y asunto en pocos días) para demostrar la detección
  const base = await consultarUno<any>(
    "SELECT * FROM tramites WHERE estado <> 'finalizado' AND es_sintetico = 1 ORDER BY id LIMIT 1",
  );
  if (base) {
    const r = await ejecutar(
      `INSERT INTO tramites (codigo, codigo_seguimiento, ciudadano_id, categoria_id, area_id, trabajador_id, asunto, descripcion, estado, prioridad, complejidad, fecha_registro, fecha_limite, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'registrado', 'media', ?, ?, ?, 1)`,
      [
        `TMP-${generarCodigoSeguimiento()}`,
        generarCodigoSeguimiento(),
        base.ciudadano_id,
        base.categoria_id,
        base.area_id,
        base.trabajador_id,
        base.asunto,
        base.descripcion,
        base.complejidad,
        sumarDias(new Date(base.fecha_registro), 2),
        base.fecha_limite,
      ],
    );
    await ejecutar("UPDATE tramites SET codigo = ? WHERE id = ?", [
      formatearCodigoTramite(r.insertId),
      r.insertId,
    ]);
    await ejecutar(
      "INSERT INTO historial_tramites (tramite_id, accion, estado_nuevo, detalle) VALUES (?, 'registro', 'registrado', 'Registro sintético (posible duplicado)')",
      [r.insertId],
    );
  }

  // 7. Trámites de la ciudadana demostración (para probar el portal): observado, finalizado aprobado, en evaluación
  const ciudadanaId = ciudadanosIds[0];
  const casos: { cat: string; estado: string; dias: number; fin?: boolean }[] =
    [
      { cat: "Licencia de funcionamiento", estado: "observado", dias: 6 },
      {
        cat: "Constancia de no adeudo",
        estado: "finalizado",
        dias: 12,
        fin: true,
      },
      { cat: "Copia certificada de acta", estado: "en_evaluacion", dias: 2 },
    ];
  for (const c of casos) {
    const categoria = categorias.find((x) => x.nombre === c.cat)!;
    const registro = sumarDias(ahora, -c.dias);
    const trabajador = elegir(
      trabajadoresPorArea.get(categoria.area_id) ?? [null as any],
    );
    const r = await ejecutar(
      `INSERT INTO tramites (codigo, codigo_seguimiento, ciudadano_id, categoria_id, area_id, trabajador_id, asunto, descripcion, estado, prioridad, complejidad, fecha_registro, fecha_limite, fecha_finalizacion, observaciones, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'media', ?, ?, ?, ?, ?, 1)`,
      [
        `TMP-${generarCodigoSeguimiento()}`,
        generarCodigoSeguimiento(),
        ciudadanaId,
        categoria.id,
        categoria.area_id,
        trabajador ?? null,
        categoria.nombre,
        "Solicitud presentada por la ciudadana.",
        c.estado,
        categoria.complejidad_base,
        registro,
        aFechaSql(sumarDias(registro, categoria.plazo_dias)),
        c.fin ? sumarDias(registro, 4) : null,
        c.estado === "observado"
          ? "Falta adjuntar copia legible del documento de identidad."
          : null,
      ],
    );
    await ejecutar("UPDATE tramites SET codigo = ? WHERE id = ?", [
      formatearCodigoTramite(r.insertId, registro),
      r.insertId,
    ]);
    const flujo: string[] = ["registrado", "en_evaluacion"];
    if (c.estado === "observado") flujo.push("observado");
    if (c.fin) flujo.push("aprobado", "finalizado");
    if (c.estado === "en_evaluacion") flujo.length = 2;
    let anterior: string | null = null;
    let k = 0;
    for (const e of flujo) {
      await ejecutar(
        "INSERT INTO historial_tramites (tramite_id, accion, estado_anterior, estado_nuevo, detalle, fecha) VALUES (?, ?, ?, ?, ?, ?)",
        [
          r.insertId,
          anterior ? "cambio_estado" : "registro",
          anterior,
          e,
          e === "observado"
            ? "Falta adjuntar copia legible del documento de identidad."
            : "Registro sintético",
          sumarDias(registro, k++),
        ],
      );
      anterior = e;
    }
    await ejecutar(
      `INSERT INTO documentos (tramite_id, tipo_documento, nombre_original, nombre_almacenado, mime, tamano_bytes, hash_sha256, texto_extraido, observado, observacion, es_sintetico, creado_en)
      VALUES (?, 'sin_clasificar', 'documento-identidad-demo.pdf', ?, 'application/pdf', ?, ?, ?, ?, ?, 1, ?)`,
      [
        r.insertId,
        nombrePdfBase,
        pdfBase.length,
        hashPdfBase,
        textoPdfBase,
        c.estado === "observado" ? 1 : 0,
        c.estado === "observado" ? "La copia no es legible." : null,
        registro,
      ],
    );
    await notificar(
      { usuarioId: ids["ciudadano@demo.local"], canal: "portal" },
      {
        tramiteId: r.insertId,
        evento:
          c.estado === "observado" ? "documento_observado" : "cambio_estado",
        titulo: `${formatearCodigoTramite(r.insertId, registro)}: ${c.estado.replace("_", " ")}`,
        mensaje: `Notificación sintética de demostración sobre su trámite (${c.estado}).`,
      },
    );
  }

  // 8. Encuestas de satisfacción sintéticas sobre algunos trámites finalizados
  const finalizados = await consultar<{ id: number }>(
    "SELECT id FROM tramites WHERE estado = 'finalizado' AND es_sintetico = 1 ORDER BY RAND() LIMIT 60",
  );
  for (const f of finalizados)
    await ejecutar(
      "INSERT IGNORE INTO encuestas_satisfaccion (tramite_id, puntaje, comentario) VALUES (?, ?, NULL)",
      [f.id, Math.min(5, Math.max(1, Math.round(3.9 + normal() * 0.9)))],
    );

  // 9. Convocatorias y postulantes
  await sembrarSeleccion(ids, areas);

  await ejecutar(
    "INSERT INTO configuracion (clave, valor, descripcion) VALUES ('demo.sembrado', 'true', 'Indica que los datos sintéticos de demostración ya fueron creados')",
  );
  console.log(
    `[demo] listo: ${N_HISTORICOS} trámites históricos y ${abiertos.length + casos.length + 1} abiertos (sintéticos).`,
  );
}

async function sembrarSeleccion(
  ids: Record<string, number>,
  areas: { id: number; sigla: string }[],
) {
  const hoy = new Date();
  const area = (s: string) => areas.find((a) => a.sigla === s)?.id ?? null;
  const definiciones = [
    {
      puesto: "Asistente administrativo de Mesa de Partes",
      area: area("MDP"),
      estado: "publicada",
      inicio: -20,
      cierre: 20,
      anios: 2,
      vacantes: 2,
      formacion:
        "Bachiller o título técnico en Administración o carreras afines",
      descripcion:
        "Atención al ciudadano, recepción y registro de documentos, y archivo en la mesa de partes de la municipalidad.",
      requisitos: [
        [
          "formacion",
          "Bachiller o título técnico en Administración o carreras afines",
          1,
          3,
        ],
        [
          "experiencia",
          "Experiencia mínima de 2 años en labores administrativas",
          1,
          3,
        ],
        ["habilidad", "Atención al ciudadano", 1, 2],
        ["habilidad", "Gestión documental", 0, 2],
        ["conocimiento", "Microsoft Excel", 1, 2],
        ["conocimiento", "Microsoft Word", 1, 1],
        ["habilidad", "Redacción administrativa", 0, 1],
      ],
      cvs: [
        "mesa_fuerte",
        "mesa_medio",
        "mesa_debil",
        "mesa_medio",
        "mesa_fuerte",
      ],
    },
    {
      puesto: "Técnico de soporte informático",
      area: area("SGE"),
      estado: "publicada",
      inicio: -10,
      cierre: 25,
      anios: 3,
      vacantes: 1,
      formacion: "Técnico o ingeniería en Sistemas, Computación o Informática",
      descripcion:
        "Soporte técnico a usuarios internos, mantenimiento de redes y administración básica de bases de datos.",
      requisitos: [
        [
          "formacion",
          "Técnico o ingeniería en Sistemas, Computación o Informática",
          1,
          3,
        ],
        [
          "experiencia",
          "Experiencia mínima de 3 años en soporte técnico o desarrollo",
          1,
          3,
        ],
        ["conocimiento", "SQL", 1, 2],
        ["conocimiento", "Redes", 1, 2],
        ["habilidad", "Soporte técnico", 1, 2],
        ["conocimiento", "Python", 0, 1],
        ["idioma", "Inglés", 0, 1],
      ],
      cvs: ["ti_fuerte", "ti_medio", "mesa_medio"],
    },
    {
      puesto: "Inspector de obras y desarrollo urbano",
      area: area("ODU"),
      estado: "cerrada",
      inicio: -60,
      cierre: -15,
      anios: 5,
      vacantes: 1,
      formacion: "Ingeniero civil o arquitecto colegiado",
      descripcion:
        "Supervisión de obras públicas y verificación de conformidad de obra.",
      requisitos: [
        ["formacion", "Ingeniero civil o arquitecto", 1, 3],
        [
          "experiencia",
          "Experiencia mínima de 5 años en supervisión de obras",
          1,
          3,
        ],
        ["conocimiento", "AutoCAD", 1, 2],
        ["habilidad", "Supervisión de obras", 1, 3],
        ["conocimiento", "Topografía", 0, 1],
        ["conocimiento", "Contrataciones del Estado", 0, 2],
      ],
      cvs: ["obras_fuerte", "obras_medio"],
    },
  ];

  const postulanteDemoDni = documentoSintetico();
  const postulanteDemo = await ejecutar(
    "INSERT INTO postulantes (usuario_id, tipo_documento, numero_documento, nombres, apellidos, correo, telefono, consentimiento_datos, es_sintetico) VALUES (?, 'DNI', ?, 'Pablo', 'Postulante Ramos', 'postulante@demo.local', '900000002', 1, 1)",
    [ids["postulante@demo.local"], postulanteDemoDni],
  );

  let primeraConv = true;
  for (const d of definiciones) {
    const r = await ejecutar(
      `INSERT INTO convocatorias (codigo, puesto, area_id, descripcion, formacion_requerida, anios_experiencia_minimos, vacantes, estado, fecha_inicio, fecha_cierre, creado_por, es_sintetico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        `TMP-${generarCodigoSeguimiento()}`,
        d.puesto,
        d.area,
        d.descripcion,
        d.formacion,
        d.anios,
        d.vacantes,
        d.estado,
        aFechaSql(sumarDias(hoy, d.inicio)),
        aFechaSql(sumarDias(hoy, d.cierre)),
        ids["rrhh@demo.local"],
      ],
    );
    await ejecutar("UPDATE convocatorias SET codigo = ? WHERE id = ?", [
      formatearCodigoConvocatoria(r.insertId),
      r.insertId,
    ]);
    for (const [tipo, desc, oblig, peso] of d.requisitos) {
      await ejecutar(
        "INSERT INTO requisitos_convocatoria (convocatoria_id, tipo, descripcion, obligatorio, peso) VALUES (?, ?, ?, ?, ?)",
        [r.insertId, tipo, desc, oblig, peso],
      );
    }
    for (let i = 0; i < d.cvs.length; i++) {
      let postulanteId: number;
      let nombre: string;
      if (primeraConv && i === 0) {
        postulanteId = postulanteDemo.insertId;
        nombre = "Pablo Postulante Ramos";
      } else {
        const nombres = elegir(NOMBRES);
        const apellidos = `${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`;
        nombre = `${nombres} ${apellidos}`;
        const dni = documentoSintetico();
        const p = await ejecutar(
          "INSERT INTO postulantes (tipo_documento, numero_documento, nombres, apellidos, correo, consentimiento_datos, es_sintetico) VALUES ('DNI', ?, ?, ?, ?, 1, 1)",
          [dni, nombres, apellidos, `postulante.${dni}@demo.local`],
        );
        postulanteId = p.insertId;
      }
      const perfil = PERFILES[d.cvs[i]];
      const pdf = await crearPdf(
        textoCurriculo(nombre, perfil).slice(1),
        "Currículum vitae",
        nombre,
      );
      await registrarCurriculo({
        postulanteId,
        convocatoriaId: r.insertId,
        contenido: pdf,
        nombreOriginal: `cv-${nombre.replace(/\s+/g, "-").toLowerCase()}.pdf`,
        usuarioId: ids["rrhh@demo.local"],
        esSintetico: true,
        omitirValidacionFechas: true,
      });
    }
    primeraConv = false;
  }
}

/**
 * Parte de la demostración que requiere el motor de ML: entrenar modelos, generar predicciones y analizar currículos.
 * Se reintenta hasta que el motor esté disponible. Es idempotente.
 */
export async function completarDemostracionML(intentos = 30): Promise<void> {
  const hecho = await consultarUno<{ valor: string }>(
    "SELECT valor FROM configuracion WHERE clave = 'demo.ml_completado'",
  );
  const sembrado = await consultarUno(
    "SELECT valor FROM configuracion WHERE clave = 'demo.sembrado'",
  );
  if (hecho || !sembrado) return;
  for (let i = 1; i <= intentos; i++) {
    try {
      await ml.estado();
      break;
    } catch {
      if (i === intentos) {
        console.warn(
          "[demo] el motor de ML no respondió; podrá completarse manualmente desde la plataforma",
        );
        return;
      }
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  try {
    const entrenamiento = await ml.entrenarTramites(false);
    await registrarModelosEntrenados(entrenamiento);
    const pendientes = await consultar<{ id: number }>(
      "SELECT id FROM curriculos WHERE estado_procesamiento <> 'procesado'",
    );
    for (const c of pendientes) await procesarCurriculo(c.id);
    const abiertos = await consultar<{ id: number }>(
      "SELECT id FROM tramites WHERE estado <> 'finalizado' AND anulado = 0",
    );
    for (let i = 0; i < abiertos.length; i += 100)
      await ejecutarPredicciones(abiertos.slice(i, i + 100).map((a) => a.id));
    for (const c of await consultar<{ id: number }>(
      "SELECT id FROM convocatorias",
    ))
      await analizarConvocatoria(c.id);
    await ejecutar(
      "INSERT INTO configuracion (clave, valor, descripcion) VALUES ('demo.ml_completado', 'true', 'Modelos entrenados y análisis de demostración ejecutados')",
    );
    console.log(
      "[demo] modelos entrenados, predicciones y análisis de currículos listos",
    );
  } catch (error: any) {
    console.warn(
      "[demo] no se pudo completar la parte de ML:",
      error?.message ?? error,
    );
  }
}

if (require.main === module) {
  sembrarDemostracion()
    .then(() => completarDemostracionML())
    .then(() => cerrarPool())
    .catch((e) => {
      console.error("[demo] error:", e);
      process.exit(1);
    });
}
