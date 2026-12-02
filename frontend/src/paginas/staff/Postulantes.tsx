import { Plus, Upload } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta, Avatar, Cargando, EncabezadoPagina, InsigniaEstado, Modal, Paginador, Tabla, Tarjeta } from '../../componentes/basicos';
import { BuscadorTexto, Entrada, Selector } from '../../componentes/formularios';
import { ResumenLista } from '../../componentes/ResumenLista';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, porcentaje } from '../../utilidades/formato';

export default function Postulantes() {
  const { puede } = useAutenticacion();
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(false);
  const [f, setF] = useState({ tipo_documento: 'DNI', numero_documento: '', nombres: '', apellidos: '', correo: '', telefono: '', consentimiento_datos: false });
  const [error, setError] = useState<string | null>(null);
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(() => api.get<any>('/postulantes', { busqueda, pagina, limite: 15 }), [busqueda, pagina]);
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api.post('/postulantes', { ...f, telefono: f.telefono || null }); setModal(false); recargar(); } catch (err) { setError(mensajeDeError(err)); }
  };
  return (
    <div>
      <EncabezadoPagina titulo="Postulantes y currículos" descripcion="Los datos personales se usan solo para la gestión de la convocatoria. La evaluación no considera sexo, edad, estado civil, origen ni otros atributos personales." acciones={puede('postulantes.gestionar') ? <button className="boton-primario" onClick={() => { setError(null); setModal(true); }}><Plus className="h-4 w-4" />Nuevo postulante</button> : undefined} />
      <ResumenLista tipo="seleccion" />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm"><BuscadorTexto valor={busqueda} alCambiar={(v) => { setBusqueda(v); setPagina(1); }} placeholder="Nombre o documento" /></div>
      {errorCarga && <Alerta>{errorCarga}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <>
        <Tabla vacio={!datos.datos.length}><thead><tr><th>Documento</th><th>Postulante</th><th>Correo</th><th>Postulaciones</th></tr></thead>
          <tbody>{datos.datos.map((p: any) => <tr key={p.id}><td className="whitespace-nowrap"><span className="rounded-full bg-institucional-50 px-3 py-1 text-[13px] font-medium text-institucional-700">{p.tipo_documento} {p.numero_documento}</span></td><td><Link className="flex items-center gap-3 hover:underline" to={`/app/postulantes/${p.id}`}><Avatar nombre={`${p.nombres} ${p.apellidos}`} tam={38} /><span><span className="block font-medium">{p.apellidos}, {p.nombres}</span></span></Link></td><td>{p.correo}</td><td><span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-oro-500 px-2 text-sm font-semibold text-white">{p.postulaciones}</span></td></tr>)}</tbody></Tabla>
        <Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
      <Modal abierto={modal} titulo="Registrar postulante" alCerrar={() => setModal(false)}>
        <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-2">{error && <div className="sm:col-span-2"><Alerta>{error}</Alerta></div>}
          <Selector etiqueta="Tipo de documento" value={f.tipo_documento} onChange={campo('tipo_documento')} opciones={[{ valor: 'DNI', texto: 'DNI' }, { valor: 'CE', texto: 'Carné de extranjería' }, { valor: 'PASAPORTE', texto: 'Pasaporte' }]} />
          <Entrada etiqueta="Número" value={f.numero_documento} onChange={campo('numero_documento')} required />
          <Entrada etiqueta="Nombres" value={f.nombres} onChange={campo('nombres')} required /><Entrada etiqueta="Apellidos" value={f.apellidos} onChange={campo('apellidos')} required />
          <Entrada etiqueta="Correo" type="email" value={f.correo} onChange={campo('correo')} required /><Entrada etiqueta="Teléfono" value={f.telefono} onChange={campo('telefono')} />
          <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1" checked={f.consentimiento_datos} onChange={(e) => setF({ ...f, consentimiento_datos: e.target.checked })} />El postulante autoriza el tratamiento de sus datos personales (Ley N.° 29733).</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="boton-secundario" onClick={() => setModal(false)}>Cancelar</button><button className="boton-primario" disabled={!f.consentimiento_datos}>Guardar</button></div></form>
      </Modal>
    </div>
  );
}

export function PostulanteDetalle() {
  const { id } = useParams();
  const { puede } = useAutenticacion();
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any>(`/postulantes/${id}`), [id]);
  const { datos: convs } = usarDatos(() => api.get<any>('/convocatorias', { estado: 'publicada', limite: 50 }).catch(() => ({ datos: [] })));
  const [conv, setConv] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  if (cargando && !datos) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'No encontrado'}</Alerta>;
  const p = datos.postulante;
  const subir = async (e: FormEvent) => {
    e.preventDefault(); if (!archivo) return; setSubiendo(true); setMsg(null);
    try { const f = new FormData(); f.append('archivo', archivo); f.append('postulante_id', String(id)); f.append('convocatoria_id', conv); await api.subir('/postulantes/curriculos', f); setMsg({ t: 'exito', m: 'Currículo recibido y procesado' }); setArchivo(null); recargar(); }
    catch (err) { setMsg({ t: 'error', m: mensajeDeError(err) }); } finally { setSubiendo(false); }
  };
  return (
    <div>
      <EncabezadoPagina titulo={`${p.apellidos}, ${p.nombres}`} hero descripcion={`${p.tipo_documento} ${p.numero_documento} · ${p.correo}`} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta titulo="Habilidades identificadas" className="lg:col-span-1">{datos.habilidades.length ? <div className="flex flex-wrap gap-1">{datos.habilidades.map((h: string) => <span key={h} className="rounded bg-institucional-50 px-2 py-0.5 text-xs text-institucional-800">{h}</span>)}</div> : <p className="text-sm text-gray-500">Aún no se identificaron habilidades.</p>}</Tarjeta>
        <Tarjeta titulo="Postulaciones" className="lg:col-span-2">
          <Tabla vacio={!datos.postulaciones.length}><thead><tr><th>Convocatoria</th><th>Estado</th><th>Coincidencia con requisitos</th><th>Fecha</th><th /></tr></thead><tbody>{datos.postulaciones.map((x: any) => <tr key={x.id}><td>{x.codigo} · {x.puesto}</td><td><InsigniaEstado estado={x.estado} /></td><td>{x.porcentaje_coincidencia === null ? 'Sin analizar' : `${Number(x.porcentaje_coincidencia).toFixed(0)}%`}</td><td>{fechaCorta(x.creado_en)}</td><td><Link className="boton-enlace" to={`/app/seleccion/postulaciones/${x.id}`}>Detalle</Link></td></tr>)}</tbody></Tabla>
        </Tarjeta>
      </div>
      {puede('postulantes.gestionar') && (
        <Tarjeta className="mt-4" titulo="Registrar currículo en una convocatoria">
          <form onSubmit={subir} className="grid gap-3 sm:grid-cols-3">
            <Selector etiqueta="Convocatoria publicada" value={conv} onChange={(e) => setConv(e.target.value)} required vacio="Seleccione…" opciones={(convs?.datos ?? []).map((c: any) => ({ valor: c.id, texto: `${c.codigo} · ${c.puesto}` }))} />
            <div><label className="etiqueta" htmlFor="cv">Currículo (PDF o DOCX)</label><input id="cv" type="file" accept=".pdf,.docx" className="campo" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} required /></div>
            <div className="flex items-end"><button className="boton-primario" disabled={subiendo || !archivo || !conv}><Upload className="h-4 w-4" />{subiendo ? 'Procesando…' : 'Subir y analizar'}</button></div>
          </form>
        </Tarjeta>)}
    </div>
  );
}
export { porcentaje };
