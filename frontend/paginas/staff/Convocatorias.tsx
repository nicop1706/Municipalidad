import { Plus, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, InsigniaEstado, Modal, Paginador, Tabla, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, Entrada, FiltroSelector, Selector } from '../../componentes/formularios';
import { ResumenLista } from '../../componentes/ResumenLista';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { Area } from '../../tipos';
import { fechaCorta, humanizar } from '../../utilidades/formato';

const TIPOS_REQ = ['formacion', 'experiencia', 'conocimiento', 'habilidad', 'certificacion', 'idioma'].map((t) => ({ valor: t, texto: humanizar(t) }));
interface Req { tipo: string; descripcion: string; obligatorio: boolean; peso: number }

export function FormularioConvocatoria({ inicial, alGuardar, alCancelar }: { inicial?: any; alGuardar: () => void; alCancelar: () => void }) {
  const { datos: areas } = usarDatos(() => api.get<Area[]>('/areas').catch(() => [] as Area[]));
  const [f, setF] = useState({ puesto: inicial?.puesto ?? '', area_id: inicial?.area_id ?? '', descripcion: inicial?.descripcion ?? '', formacion_requerida: inicial?.formacion_requerida ?? '', anios_experiencia_minimos: inicial?.anios_experiencia_minimos ?? 0, vacantes: inicial?.vacantes ?? 1, fecha_inicio: inicial?.fecha_inicio?.slice(0, 10) ?? '', fecha_cierre: inicial?.fecha_cierre?.slice(0, 10) ?? '' });
  const [reqs, setReqs] = useState<Req[]>((inicial?.requisitos ?? []).map((r: any) => ({ tipo: r.tipo, descripcion: r.descripcion, obligatorio: !!r.obligatorio, peso: r.peso })));
  const [error, setError] = useState<string | null>(null);
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const cambiarReq = (i: number, p: Partial<Req>) => setReqs(reqs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    const cuerpo = { ...f, area_id: f.area_id ? Number(f.area_id) : null, anios_experiencia_minimos: Number(f.anios_experiencia_minimos), vacantes: Number(f.vacantes), descripcion: f.descripcion || null, formacion_requerida: f.formacion_requerida || null, requisitos: reqs.filter((r) => r.descripcion.trim()) };
    try { inicial?.id ? await api.put(`/convocatorias/${inicial.id}`, cuerpo) : await api.post('/convocatorias', cuerpo); alGuardar(); }
    catch (err) { setError(mensajeDeError(err)); }
  };
  return (
    <form onSubmit={guardar} className="space-y-3">
      {error && <Alerta>{error}</Alerta>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Entrada etiqueta="Puesto" value={f.puesto} onChange={campo('puesto')} required />
        <Selector etiqueta="Área" value={f.area_id} onChange={campo('area_id')} vacio="Sin área específica" opciones={(areas ?? []).map((a) => ({ valor: a.id, texto: a.nombre }))} />
        <Entrada etiqueta="Formación requerida" value={f.formacion_requerida} onChange={campo('formacion_requerida')} />
        <Entrada etiqueta="Años de experiencia mínimos" type="number" min={0} value={f.anios_experiencia_minimos} onChange={campo('anios_experiencia_minimos')} />
        <Entrada etiqueta="Vacantes" type="number" min={1} value={f.vacantes} onChange={campo('vacantes')} />
        <div className="grid grid-cols-2 gap-3"><Entrada etiqueta="Inicio" type="date" value={f.fecha_inicio} onChange={campo('fecha_inicio')} required /><Entrada etiqueta="Cierre" type="date" value={f.fecha_cierre} onChange={campo('fecha_cierre')} required /></div>
      </div>
      <AreaTexto etiqueta="Descripción del puesto" value={f.descripcion} onChange={campo('descripcion')} />
      <div>
        <div className="mb-1 flex items-center justify-between"><span className="etiqueta mb-0">Requisitos evaluables</span><button type="button" className="boton-enlace" onClick={() => setReqs([...reqs, { tipo: 'habilidad', descripcion: '', obligatorio: false, peso: 1 }])}><Plus className="h-3.5 w-3.5" />Agregar requisito</button></div>
        <p className="mb-2 text-xs text-gray-500">Defina solo criterios relacionados con el puesto. No incluya criterios discriminatorios (sexo, edad, estado civil, etc.).</p>
        {reqs.map((r, i) => (
          <div key={i} className="mb-2 grid grid-cols-12 items-center gap-2">
            <select aria-label="Tipo de requisito" className="campo col-span-3" value={r.tipo} onChange={(e) => cambiarReq(i, { tipo: e.target.value })}>{TIPOS_REQ.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select>
            <input aria-label="Descripción del requisito" className="campo col-span-5" value={r.descripcion} onChange={(e) => cambiarReq(i, { descripcion: e.target.value })} placeholder="Descripción" />
            <label className="col-span-2 flex items-center gap-1 text-xs"><input type="checkbox" checked={r.obligatorio} onChange={(e) => cambiarReq(i, { obligatorio: e.target.checked })} />Obligatorio</label>
            <select aria-label="Peso" className="campo col-span-1 px-1" value={r.peso} onChange={(e) => cambiarReq(i, { peso: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select>
            <button type="button" aria-label="Quitar requisito" className="col-span-1 text-red-600" onClick={() => setReqs(reqs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
          </div>))}
      </div>
      <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={alCancelar}>Cancelar</button><button className="boton-primario">Guardar</button></div>
    </form>
  );
}

export default function Convocatorias() {
  const { puede } = useAutenticacion();
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(false);
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any>('/convocatorias', { estado, pagina, limite: 15 }), [estado, pagina]);
  return (
    <div>
      <EncabezadoPagina titulo="Convocatorias" acciones={puede('convocatorias.gestionar') ? <button className="boton-primario" onClick={() => setModal(true)}><Plus className="h-4 w-4" />Nueva convocatoria</button> : undefined} />
      <ResumenLista tipo="seleccion" />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm"><FiltroSelector etiqueta="Estado" valor={estado} alCambiar={(v) => { setEstado(v); setPagina(1); }} opciones={[{ valor: 'borrador', texto: 'Borrador' }, { valor: 'publicada', texto: 'Publicada' }, { valor: 'cerrada', texto: 'Cerrada' }]} vacio="Todos los estados" /></div>
      {error && <Alerta>{error}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <>
        <Tabla vacio={!datos.datos.length}><thead><tr><th>Código</th><th>Puesto</th><th>Área</th><th>Estado</th><th>Vacantes</th><th>Cierre</th><th>Postulaciones</th></tr></thead>
          <tbody>{datos.datos.map((c: any) => <tr key={c.id}><td className="whitespace-nowrap"><Link className="rounded-full bg-institucional-50 px-3 py-1 text-[13px] font-semibold text-institucional-700 hover:bg-institucional-100" to={`/app/convocatorias/${c.id}`}>{c.codigo}</Link></td><td><span className="font-medium">{c.puesto}</span></td><td>{c.area ?? '—'}</td><td><InsigniaEstado estado={c.estado} /></td><td>{c.vacantes}</td><td>{fechaCorta(c.fecha_cierre)}</td><td><span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-oro-500 px-2 text-sm font-semibold text-white">{c.postulaciones}</span></td></tr>)}</tbody></Tabla>
        <Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
      <Modal abierto={modal} titulo="Nueva convocatoria" alCerrar={() => setModal(false)} ancho="max-w-3xl"><FormularioConvocatoria alGuardar={() => { setModal(false); recargar(); }} alCancelar={() => setModal(false)} /></Modal>
    </div>
  );
}

export function ConvocatoriaDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { puede } = useAutenticacion();
  const { datos: c, cargando, error, recargar } = usarDatos(() => api.get<any>(`/convocatorias/${id}`), [id]);
  const { datos: posts, recargar: recargarPosts } = usarDatos(() => api.get<any[]>(`/convocatorias/${id}/postulaciones`).catch(() => [] as any[]), [id]);
  const [editar, setEditar] = useState(false);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  const [analizando, setAnalizando] = useState(false);
  if (cargando && !c) return <Cargando />;
  if (error || !c) return <Alerta>{error ?? 'No encontrada'}</Alerta>;
  const accion = async (ruta: string, ok: string) => { setMsg(null); try { await api.post(ruta); setMsg({ t: 'exito', m: ok }); recargar(); recargarPosts(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  const analizar = async () => { setAnalizando(true); setMsg(null); try { const r = await api.post<any>(`/seleccion/convocatorias/${id}/analizar`); setMsg({ t: 'exito', m: r.mensaje ?? 'Análisis completado' }); recargarPosts(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } finally { setAnalizando(false); } };
  return (
    <div>
      <EncabezadoPagina titulo={`${c.puesto} (${c.codigo})`} hero descripcion={`${c.area ?? 'Sin área'} · ${c.vacantes} vacante(s) · del ${fechaCorta(c.fecha_inicio)} al ${fechaCorta(c.fecha_cierre)}`} acciones={<>
        <InsigniaEstado estado={c.estado} />
        {puede('convocatorias.gestionar') && c.estado === 'borrador' && <><button className="boton-secundario" onClick={() => setEditar(true)}>Editar</button><button className="boton-primario" onClick={() => accion(`/convocatorias/${id}/publicar`, 'Convocatoria publicada')}>Publicar</button></>}
        {puede('convocatorias.gestionar') && c.estado === 'publicada' && <button className="boton-secundario" onClick={() => accion(`/convocatorias/${id}/cerrar`, 'Convocatoria cerrada')}>Cerrar convocatoria</button>}
        {puede('seleccion.evaluar') && <button className="boton-primario" disabled={analizando} onClick={analizar}>{analizando ? 'Analizando…' : 'Analizar currículos'}</button>}
        <button className="boton-secundario" onClick={() => navegar(`/app/seleccion/convocatorias/${id}`)}>Ver resultados</button></>} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Perfil del puesto"><p className="whitespace-pre-wrap text-sm">{c.descripcion ?? 'Sin descripción'}</p><p className="mt-2 text-sm"><b>Formación:</b> {c.formacion_requerida ?? '—'} · <b>Experiencia mínima:</b> {c.anios_experiencia_minimos} año(s)</p></Tarjeta>
        <Tarjeta titulo="Requisitos evaluables"><ul className="space-y-1 text-sm">{c.requisitos.map((r: any) => <li key={r.id}><b>{humanizar(r.tipo)}:</b> {r.descripcion} <span className="text-xs text-gray-500">(peso {r.peso}{r.obligatorio ? ', obligatorio' : ''})</span></li>)}{!c.requisitos.length && <li className="text-gray-500">Sin requisitos definidos.</li>}</ul></Tarjeta>
      </div>
      <Tarjeta className="mt-4" titulo={`Postulaciones (${posts?.length ?? 0})`}>
        <Tabla vacio={!posts?.length}><thead><tr><th>Postulante</th><th>Estado</th><th>Registrada</th><th>Detalle</th></tr></thead><tbody>{posts?.map((p) => <tr key={p.id}><td>{p.postulante}</td><td><InsigniaEstado estado={p.estado} /></td><td>{fechaCorta(p.creado_en)}</td><td><Link className="boton-enlace" to={`/app/seleccion/postulaciones/${p.id}`}>Ver evaluación</Link></td></tr>)}</tbody></Tabla>
      </Tarjeta>
      <Modal abierto={editar} titulo="Editar convocatoria" alCerrar={() => setEditar(false)} ancho="max-w-3xl"><FormularioConvocatoria inicial={c} alGuardar={() => { setEditar(false); recargar(); }} alCancelar={() => setEditar(false)} /></Modal>
    </div>
  );
}
