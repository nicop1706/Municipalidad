import { Download, Upload } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, EstadoVacio, InsigniaEstado, Tabla, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, Entrada, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, fechaHora, humanizar, numero, tamano } from '../../utilidades/formato';

export function MisTramites() {
  const { datos, cargando, error } = usarDatos(() => api.get<any[]>('/portal/tramites'));
  if (cargando) return <Cargando />;
  return (
    <div>
      <EncabezadoPagina titulo="Mis trámites" descripcion="Aquí puede seguir el estado de sus solicitudes y adjuntar documentos." acciones={<Link to="/portal/nuevo" className="boton-primario">Nuevo trámite</Link>} />
      {error && <Alerta>{error}</Alerta>}
      {!datos?.length ? <EstadoVacio titulo="Aún no ha presentado trámites" detalle="Presente su primera solicitud desde «Nuevo trámite»." /> : (
        <Tabla><thead><tr><th>Código</th><th>Asunto</th><th>Categoría</th><th>Estado</th><th>Fecha límite</th><th>Código de seguimiento</th></tr></thead>
          <tbody>{datos.map((t) => <tr key={t.id}><td><Link className="boton-enlace" to={`/portal/tramites/${t.id}`}>{t.codigo}</Link></td><td>{t.asunto}</td><td>{t.categoria}</td><td><InsigniaEstado estado={t.estado} /></td><td>{fechaCorta(t.fecha_limite)}</td><td className="font-mono text-xs">{t.codigo_seguimiento}</td></tr>)}</tbody></Tabla>)}
    </div>
  );
}

export function NuevoTramitePortal() {
  const navegar = useNavigate();
  const { datos: categorias } = usarDatos(() => api.get<any[]>('/publico/categorias'));
  const [categoria, setCategoria] = useState('');
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cat = categorias?.find((c) => String(c.id) === categoria);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setEnviando(true);
    try { const r = await api.post<{ id: number }>('/portal/tramites', { categoria_id: Number(categoria), asunto, descripcion: descripcion || null }); navegar(`/portal/tramites/${r.id}`); }
    catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina titulo="Nuevo trámite" descripcion="Elija el tipo de trámite y describa su solicitud. Luego podrá adjuntar los documentos requeridos." />
      <form onSubmit={enviar} className="tarjeta space-y-3">{error && <Alerta>{error}</Alerta>}
        <Selector etiqueta="Tipo de trámite" value={categoria} onChange={(e) => setCategoria(e.target.value)} required vacio="Seleccione…" opciones={(categorias ?? []).map((c) => ({ valor: c.id, texto: c.nombre }))} />
        {cat && <Alerta tipo="info">{cat.descripcion} Plazo de atención referencial: <b>{cat.plazo_dias} días</b>. Documentos requeridos: <b>{cat.documentos_requeridos}</b>. Área: {cat.area}.</Alerta>}
        <Entrada etiqueta="Asunto" value={asunto} onChange={(e) => setAsunto(e.target.value)} required minLength={5} maxLength={200} />
        <AreaTexto etiqueta="Descripción de su solicitud" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={5000} />
        <div className="flex justify-end"><button className="boton-primario" disabled={enviando}>{enviando ? 'Enviando…' : 'Presentar trámite'}</button></div></form>
    </div>
  );
}

export function DetalleTramitePortal() {
  const { id } = useParams();
  const { datos: t, cargando, error, recargar } = usarDatos(() => api.get<any>(`/portal/tramites/${id}`), [id]);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [observado, setObservado] = useState('');
  const [puntaje, setPuntaje] = useState('5');
  const [comentario, setComentario] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  if (cargando && !t) return <Cargando />;
  if (error || !t) return <Alerta>{error ?? 'No encontrado'}</Alerta>;
  const subir = async (e: FormEvent, subsanar: boolean) => {
    e.preventDefault(); if (!archivo) return; setSubiendo(true); setMsg(null);
    try { const f = new FormData(); f.append('archivo', archivo); if (subsanar && observado) f.append('documento_observado_id', observado); await api.subir(`/portal/tramites/${id}/${subsanar ? 'subsanar' : 'documentos'}`, f); setMsg({ t: 'exito', m: subsanar ? 'Documento corregido enviado' : 'Documento adjuntado' }); setArchivo(null); recargar(); }
    catch (err) { setMsg({ t: 'error', m: mensajeDeError(err) }); } finally { setSubiendo(false); }
  };
  const calificar = async (e: FormEvent) => { e.preventDefault(); try { await api.post(`/portal/tramites/${id}/satisfaccion`, { puntaje: Number(puntaje), comentario: comentario || null }); setMsg({ t: 'exito', m: 'Gracias por su calificación' }); recargar(); } catch (err) { setMsg({ t: 'error', m: mensajeDeError(err) }); } };
  const docsObservados = t.documentos.filter((d: any) => d.observado);
  return (
    <div>
      <EncabezadoPagina titulo={t.codigo} hero descripcion={t.asunto} acciones={<>
        <InsigniaEstado estado={t.estado} />
        {t.puede_descargar_constancia && <button className="boton-secundario" onClick={() => api.descargar(`/portal/tramites/${id}/constancia`, `constancia-${t.codigo}.pdf`).catch((e) => setMsg({ t: 'error', m: mensajeDeError(e) }))}><Download className="h-4 w-4" />Constancia (PDF)</button>}</>} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      {t.observaciones && <div className="mb-3"><Alerta tipo="aviso"><b>Observación del personal:</b> {t.observaciones}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta titulo="Resumen" className="lg:col-span-1"><dl className="space-y-2 text-sm"><div><dt className="text-gray-500">Categoría</dt><dd>{t.categoria}</dd></div><div><dt className="text-gray-500">Registrado</dt><dd>{fechaCorta(t.fecha_registro)}</dd></div><div><dt className="text-gray-500">Fecha límite</dt><dd>{fechaCorta(t.fecha_limite)}</dd></div><div><dt className="text-gray-500">Tiempo estimado</dt><dd>{numero(t.tiempo_estimado_dias)} días</dd></div><div><dt className="text-gray-500">Código de seguimiento</dt><dd className="font-mono">{t.codigo_seguimiento}</dd></div></dl>{t.aviso_estimado && <p className="mt-3 text-xs text-gray-500">{t.aviso_estimado}</p>}</Tarjeta>
        <Tarjeta titulo="Historial" className="lg:col-span-2"><ol className="space-y-3 border-l-2 border-institucional-200 pl-4">{t.historial.map((h: any, i: number) => <li key={i}><p className="text-sm font-medium">{h.detalle || humanizar(h.accion)}</p><p className="text-xs text-gray-500">{fechaHora(h.fecha)}</p></li>)}</ol></Tarjeta>
      </div>
      <Tarjeta className="mt-4" titulo={`Mis documentos (${t.documentos.length})`}>
        <Tabla vacio={!t.documentos.length}><thead><tr><th>Archivo</th><th>Tipo</th><th>Versión</th><th>Estado</th><th /></tr></thead><tbody>{t.documentos.map((d: any) => <tr key={d.id}><td>{d.nombre_original}</td><td>{humanizar(d.tipo_documento)}</td><td>v{d.version}</td><td>{d.observado ? <span className="text-orange-700">Observado: {d.observacion}</span> : 'Recibido'}</td><td><button className="boton-enlace" onClick={() => api.descargar(`/portal/documentos/${d.id}/archivo`, d.nombre_original).catch((e) => setMsg({ t: 'error', m: mensajeDeError(e) }))}>Descargar</button></td></tr>)}</tbody></Tabla>
        {!['finalizado', 'rechazado'].includes(t.estado) && (
          <form onSubmit={(e) => subir(e, false)} className="mt-3 flex flex-wrap items-end gap-2"><div><label className="etiqueta" htmlFor="adj">Adjuntar documento (PDF, PNG o JPG, máx. 10 MB)</label><input id="adj" type="file" accept=".pdf,.png,.jpg,.jpeg" className="campo" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} /></div><button className="boton-secundario" disabled={!archivo || subiendo}><Upload className="h-4 w-4" />Adjuntar</button></form>)}
        {t.puede_subsanar && (
          <form onSubmit={(e) => subir(e, true)} className="mt-4 space-y-2 rounded border border-orange-200 bg-orange-50 p-3"><p className="text-sm font-medium text-orange-900">Subsanar observación</p>
            <Selector etiqueta="Documento observado que corrige" value={observado} onChange={(e) => setObservado(e.target.value)} vacio="Seleccione…" opciones={docsObservados.map((d: any) => ({ valor: d.id, texto: `${d.nombre_original} (${d.observacion})` }))} />
            <input aria-label="Documento corregido" type="file" accept=".pdf,.png,.jpg,.jpeg" className="campo" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} /><button className="boton-primario" disabled={!archivo || subiendo}>Enviar documento corregido</button></form>)}
      </Tarjeta>
      {t.puede_calificar && (
        <Tarjeta className="mt-4" titulo="Califique la atención recibida"><form onSubmit={calificar} className="grid gap-3 sm:grid-cols-3"><Selector etiqueta="Puntaje" value={puntaje} onChange={(e) => setPuntaje(e.target.value)} opciones={[5, 4, 3, 2, 1].map((n) => ({ valor: n, texto: `${n} - ${['', 'Muy mala', 'Mala', 'Regular', 'Buena', 'Excelente'][n]}` }))} /><div className="sm:col-span-2"><Entrada etiqueta="Comentario (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} maxLength={500} /></div><button className="boton-primario sm:col-span-3 sm:w-fit">Enviar calificación</button></form></Tarjeta>)}
    </div>
  );
}

export function PerfilCiudadano() {
  const { datos, cargando } = usarDatos(() => api.get<any>('/portal/perfil'));
  if (cargando) return <Cargando />;
  return datos ? (
    <Tarjeta titulo="Mis datos registrados" className="mx-auto mb-4 max-w-2xl"><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-gray-500">Documento</dt><dd>{datos.tipo_documento} {datos.numero_documento}</dd></div><div><dt className="text-gray-500">Nombre</dt><dd>{datos.nombres} {datos.apellidos}</dd></div><div><dt className="text-gray-500">Correo</dt><dd>{datos.correo}</dd></div><div><dt className="text-gray-500">Teléfono</dt><dd>{datos.telefono ?? '—'}</dd></div><div className="col-span-2"><dt className="text-gray-500">Consentimiento de datos personales (Ley N.° 29733)</dt><dd>{datos.consentimiento_datos ? `Otorgado el ${fechaCorta(datos.fecha_consentimiento)}` : 'No registrado'}</dd></div></dl></Tarjeta>
  ) : null;
}
export { tamano };
