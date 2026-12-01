import { Mail, MapPin, Phone, Plus, ShieldCheck } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta, Avatar, Cargando, DatoIcono, EncabezadoPagina, InsigniaEstado, Modal, Paginador, Tabla, Tarjeta } from '../../componentes/basicos';
import { ResumenLista } from '../../componentes/ResumenLista';
import { BuscadorTexto, Entrada, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, fechaHora } from '../../utilidades/formato';

const VACIO = { tipo_documento: 'DNI', numero_documento: '', nombres: '', apellidos: '', correo: '', telefono: '', direccion: '', consentimiento_datos: false };

export default function Ciudadanos() {
  const { puede } = useAutenticacion();
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(false);
  const [f, setF] = useState(VACIO);
  const [error, setError] = useState<string | null>(null);
  const { datos, cargando, error: errorCarga, recargar } = usarDatos(() => api.get<any>('/ciudadanos', { busqueda, pagina, limite: 15 }), [busqueda, pagina]);
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api.post('/ciudadanos', { ...f, correo: f.correo || null, telefono: f.telefono || null, direccion: f.direccion || null }); setModal(false); setF(VACIO); recargar(); }
    catch (err) { setError(mensajeDeError(err)); }
  };
  return (
    <div>
      <EncabezadoPagina titulo="Ciudadanos" descripcion="Los números de documento se muestran enmascarados en el listado. Cada consulta de un detalle queda registrada en la auditoría." acciones={puede('ciudadanos.gestionar') ? <button className="boton-primario" onClick={() => { setError(null); setModal(true); }}><Plus className="h-4 w-4" />Nuevo ciudadano</button> : undefined} />
      <ResumenLista tipo="ciudadanos" />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm"><BuscadorTexto valor={busqueda} alCambiar={(v) => { setBusqueda(v); setPagina(1); }} placeholder="Nombre o documento" /></div>
      {errorCarga && <Alerta>{errorCarga}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <>
        <Tabla vacio={!datos.datos.length}><thead><tr><th>Documento</th><th>Apellidos y nombres</th><th>Correo</th><th>Teléfono</th><th>Trámites</th></tr></thead>
          <tbody>{datos.datos.map((c: any) => <tr key={c.id}><td className="whitespace-nowrap"><span className="rounded-full bg-institucional-50 px-3 py-1 text-[13px] font-medium text-institucional-700">{c.tipo_documento} {c.numero_documento}</span></td><td><Link className="flex items-center gap-3 hover:underline" to={`/app/ciudadanos/${c.id}`}><Avatar nombre={`${c.nombres} ${c.apellidos}`} tam={38} /><span><span className="block font-medium">{c.apellidos}, {c.nombres}</span></span></Link></td><td><span className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 shrink-0 text-oro-600" />{c.correo ?? '—'}</span></td><td><span className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 shrink-0 text-oro-600" />{c.telefono ?? '—'}</span></td><td><span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-oro-500 px-2 text-sm font-semibold text-white">{c.total_tramites}</span></td></tr>)}</tbody></Tabla>
        <Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
      <Modal abierto={modal} titulo="Registrar ciudadano" alCerrar={() => setModal(false)}>
        <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-2">
          {error && <div className="sm:col-span-2"><Alerta>{error}</Alerta></div>}
          <Selector etiqueta="Tipo de documento" value={f.tipo_documento} onChange={campo('tipo_documento')} opciones={[{ valor: 'DNI', texto: 'DNI' }, { valor: 'CE', texto: 'Carné de extranjería' }, { valor: 'PASAPORTE', texto: 'Pasaporte' }, { valor: 'RUC', texto: 'RUC' }]} />
          <Entrada etiqueta="Número" value={f.numero_documento} onChange={campo('numero_documento')} required />
          <Entrada etiqueta="Nombres" value={f.nombres} onChange={campo('nombres')} required /><Entrada etiqueta="Apellidos" value={f.apellidos} onChange={campo('apellidos')} required />
          <Entrada etiqueta="Correo" type="email" value={f.correo} onChange={campo('correo')} /><Entrada etiqueta="Teléfono" value={f.telefono} onChange={campo('telefono')} />
          <div className="sm:col-span-2"><Entrada etiqueta="Dirección" value={f.direccion} onChange={campo('direccion')} /></div>
          <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1" checked={f.consentimiento_datos} onChange={(e) => setF({ ...f, consentimiento_datos: e.target.checked })} />El ciudadano autoriza el tratamiento de sus datos personales (Ley N.° 29733).</label>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="boton-secundario" onClick={() => setModal(false)}>Cancelar</button><button className="boton-primario" disabled={!f.consentimiento_datos}>Guardar</button></div>
        </form>
      </Modal>
    </div>
  );
}

export function CiudadanoDetalle() {
  const { id } = useParams();
  const { puede } = useAutenticacion();
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any>(`/ciudadanos/${id}`), [id]);
  const [edicion, setEdicion] = useState(false);
  const [f, setF] = useState<any>({});
  const [errorForm, setErrorForm] = useState<string | null>(null);
  if (cargando && !datos) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'No encontrado'}</Alerta>;
  const c = datos.ciudadano;
  const abrir = () => { setF({ tipo_documento: c.tipo_documento, numero_documento: c.numero_documento, nombres: c.nombres, apellidos: c.apellidos, correo: c.correo ?? '', telefono: c.telefono ?? '', direccion: c.direccion ?? '' }); setErrorForm(null); setEdicion(true); };
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.put(`/ciudadanos/${id}`, { ...f, correo: f.correo || null, telefono: f.telefono || null, direccion: f.direccion || null }); setEdicion(false); recargar(); }
    catch (err) { setErrorForm(mensajeDeError(err)); }
  };
  return (
    <div>
      <EncabezadoPagina titulo={`${c.apellidos}, ${c.nombres}`} hero descripcion={`${c.tipo_documento} ${c.numero_documento}`} acciones={<>
        {puede('tramites.crear') && <Link to={`/app/tramites/nuevo?ciudadano_id=${c.id}`} className="boton-primario">Nuevo trámite</Link>}
        {puede('ciudadanos.gestionar') && <button className="boton-secundario" onClick={abrir}>Editar datos</button>}</>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta titulo="Datos de contacto">
          <div className="mb-5 flex items-center gap-3"><Avatar nombre={`${c.nombres} ${c.apellidos}`} tam={54} /><div><p className="font-semibold">{c.nombres} {c.apellidos}</p><p className="text-xs text-gray-500">{c.tipo_documento} {c.numero_documento}</p></div></div>
          <dl className="space-y-4">
            <DatoIcono icono={Mail} titulo="Correo">{c.correo ?? '—'}</DatoIcono>
            <DatoIcono icono={Phone} titulo="Teléfono">{c.telefono ?? '—'}</DatoIcono>
            <DatoIcono icono={MapPin} titulo="Dirección">{c.direccion ?? '—'}</DatoIcono>
            <DatoIcono icono={ShieldCheck} titulo="Consentimiento de datos">{c.consentimiento_datos ? `Registrado el ${fechaCorta(c.fecha_consentimiento)}` : 'No registrado'}</DatoIcono>
          </dl>
        </Tarjeta>
        <Tarjeta titulo={`Trámites (${datos.solicitudes.length})`} className="lg:col-span-2">
          <Tabla vacio={!datos.solicitudes.length}><thead><tr><th>Código</th><th>Asunto</th><th>Estado</th><th>Vence</th></tr></thead><tbody>{datos.solicitudes.map((s: any) => <tr key={s.id}><td><Link className="boton-enlace" to={`/app/tramites/${s.id}`}>{s.codigo}</Link></td><td>{s.asunto}</td><td><InsigniaEstado estado={s.estado} /></td><td>{fechaCorta(s.fecha_limite)}</td></tr>)}</tbody></Tabla>
        </Tarjeta>
      </div>
      <Tarjeta className="mt-4" titulo="Historial reciente (visible al ciudadano)">
        <ul className="space-y-3 border-l-2 border-oro-500/60 pl-4 text-sm">{datos.historial.slice(0, 15).map((h: any, i: number) => <li key={i} className="relative"><span aria-hidden="true" className="absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full bg-oro-500" /><b>{h.codigo}</b> · {h.detalle || h.accion} <span className="block text-xs text-gray-500">{fechaHora(h.fecha)}</span></li>)}{!datos.historial.length && <li className="text-gray-500">Sin movimientos.</li>}</ul>
      </Tarjeta>
      <Modal abierto={edicion} titulo="Editar datos del ciudadano" alCerrar={() => setEdicion(false)}>
        <form onSubmit={guardar} className="grid gap-3 sm:grid-cols-2">
          {errorForm && <div className="sm:col-span-2"><Alerta>{errorForm}</Alerta></div>}
          <Entrada etiqueta="Nombres" value={f.nombres ?? ''} onChange={campo('nombres')} required /><Entrada etiqueta="Apellidos" value={f.apellidos ?? ''} onChange={campo('apellidos')} required />
          <Entrada etiqueta="Correo" type="email" value={f.correo ?? ''} onChange={campo('correo')} /><Entrada etiqueta="Teléfono" value={f.telefono ?? ''} onChange={campo('telefono')} />
          <div className="sm:col-span-2"><Entrada etiqueta="Dirección" value={f.direccion ?? ''} onChange={campo('direccion')} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="boton-secundario" onClick={() => setEdicion(false)}>Cancelar</button><button className="boton-primario">Guardar</button></div>
        </form>
      </Modal>
    </div>
  );
}
