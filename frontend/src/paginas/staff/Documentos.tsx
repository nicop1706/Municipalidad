import { Download, Eye, FileText } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, Insignia, Paginador, Tabla, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, BuscadorTexto, FiltroSelector, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { TIPOS_DOCUMENTO, fechaHora, humanizar, tamano } from '../../utilidades/formato';

const OPC_TIPOS = TIPOS_DOCUMENTO.map((t) => ({ valor: t, texto: humanizar(t) }));

export default function Documentos() {
  const { puede } = useAutenticacion();
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [observado, setObservado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const { datos, cargando, error: errorCarga } = usarDatos(() => api.get<any>('/documentos', { busqueda, tipo, observado, pagina, limite: 15 }), [busqueda, tipo, observado, pagina]);
  return (
    <div>
      <EncabezadoPagina titulo="Documentos" descripcion="La búsqueda incluye el texto extraído (con OCR cuando el documento es una imagen o un PDF escaneado). Los documentos se asocian a un trámite desde su detalle." />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm">
        <BuscadorTexto valor={busqueda} alCambiar={(v) => { setBusqueda(v); setPagina(1); }} placeholder="Nombre o contenido del documento" />
        <FiltroSelector etiqueta="Tipo" valor={tipo} alCambiar={(v) => { setTipo(v); setPagina(1); }} opciones={OPC_TIPOS} vacio="Todos los tipos" />
        <FiltroSelector etiqueta="Observación" valor={observado} alCambiar={(v) => { setObservado(v); setPagina(1); }} opciones={[{ valor: 'true', texto: 'Observados' }, { valor: 'false', texto: 'Conformes' }]} vacio="Todos" />
      </div>
      {(error || errorCarga) && <Alerta>{error ?? errorCarga}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <>
        <Tabla vacio={!datos.datos.length}><thead><tr><th>Archivo</th><th>Trámite</th><th>Tipo</th><th>Versión</th><th>Tamaño</th><th>Registrado</th><th>Acciones</th></tr></thead>
          <tbody>{datos.datos.map((d: any) => (
            <tr key={d.id}><td><Link className="inline-flex items-center gap-3 font-medium hover:underline" to={`/app/documentos/${d.id}`}><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3ecd2] text-oro-600"><FileText className="h-4 w-4" /></span>{d.nombre_original}</Link>{d.usado_ocr ? <Insignia clase="ml-1 bg-purple-100 text-purple-800">OCR</Insignia> : null}{d.observado ? <Insignia clase="ml-1 bg-orange-100 text-orange-800">observado</Insignia> : null}{d.fragmento && <span className="block text-xs text-gray-500">…{d.fragmento}…</span>}</td>
              <td>{d.tramite_codigo ? <Link className="boton-enlace" to={`/app/tramites/${d.tramite_id}`}>{d.tramite_codigo}</Link> : '—'}</td><td>{humanizar(d.tipo_documento)}</td><td>v{d.version}</td><td>{tamano(d.tamano_bytes)}</td><td>{fechaHora(d.creado_en)}</td>
              <td className="whitespace-nowrap">{puede('documentos.descargar') && <><button className="boton-enlace mr-3" onClick={() => api.abrir(`/documentos/${d.id}/archivo`).catch((e) => setError(mensajeDeError(e)))}><Eye className="h-3.5 w-3.5" />Ver</button><button className="boton-enlace" onClick={() => api.descargar(`/documentos/${d.id}/archivo`, d.nombre_original, { descargar: 'true' }).catch((e) => setError(mensajeDeError(e)))}><Download className="h-3.5 w-3.5" />Descargar</button></>}</td></tr>))}</tbody></Tabla>
        <Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
    </div>
  );
}

export function DocumentoDetalle() {
  const { id } = useParams();
  const { puede } = useAutenticacion();
  const { datos: d, cargando, error, recargar } = usarDatos(() => api.get<any>(`/documentos/${id}`), [id]);
  const [observacion, setObservacion] = useState('');
  const [tipo, setTipo] = useState('');
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  if (cargando && !d) return <Cargando />;
  if (error || !d) return <Alerta>{error ?? 'No encontrado'}</Alerta>;
  const ejecutar = async (fn: () => Promise<unknown>, ok: string) => { setMsg(null); try { await fn(); setMsg({ t: 'exito', m: ok }); recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  const observar = (e: FormEvent) => { e.preventDefault(); ejecutar(() => api.put(`/documentos/${id}/observar`, { observacion }), 'Observación registrada y notificada').then(() => setObservacion('')); };
  return (
    <div>
      <EncabezadoPagina titulo={d.nombre_original} hero descripcion={`Versión ${d.version} · ${tamano(d.tamano_bytes)} · ${d.mime}`} acciones={puede('documentos.descargar') ? <><button className="boton-secundario" onClick={() => api.abrir(`/documentos/${id}/archivo`).catch((e) => setMsg({ t: 'error', m: mensajeDeError(e) }))}>Ver</button><button className="boton-primario" onClick={() => api.descargar(`/documentos/${id}/archivo`, d.nombre_original, { descargar: 'true' }).catch((e) => setMsg({ t: 'error', m: mensajeDeError(e) }))}>Descargar</button></> : undefined} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t === 'error' ? 'error' : 'exito'}>{msg.m}</Alerta></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta titulo="Clasificación" className="lg:col-span-1">
          <p className="text-sm">Tipo registrado: <b>{humanizar(d.tipo_documento)}</b></p>
          <p className="mb-3 text-sm">Sugerencia automática: <b>{d.clasificacion_automatica ? humanizar(d.clasificacion_automatica) : 'sin sugerencia'}</b></p>
          {puede('documentos.subir') && <div className="space-y-2"><Selector etiqueta="Cambiar tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} vacio="Seleccione…" opciones={OPC_TIPOS} /><button className="boton-secundario" disabled={!tipo} onClick={() => ejecutar(() => api.put(`/documentos/${id}/clasificar`, { tipo_documento: tipo }), 'Tipo actualizado')}>Guardar tipo</button></div>}
          <p className="mt-3 text-xs text-gray-500">{d.usado_ocr ? 'Se aplicó OCR para extraer el texto.' : 'Texto extraído directamente del archivo.'} · Huella SHA-256: <span className="break-all font-mono">{d.hash_sha256?.slice(0, 16)}…</span></p>
        </Tarjeta>
        <Tarjeta titulo="Revisión" className="lg:col-span-2">
          {d.observado ? <div className="space-y-2"><Alerta tipo="aviso"><b>Observado:</b> {d.observacion}</Alerta>{puede('documentos.subir') && <button className="boton-secundario" onClick={() => ejecutar(() => api.put(`/documentos/${id}/levantar-observacion`), 'Observación levantada')}>Levantar observación</button>}</div> : (
            puede('documentos.subir') ? <form onSubmit={observar} className="space-y-2"><AreaTexto etiqueta="Observar documento (el ciudadano será notificado)" value={observacion} onChange={(e) => setObservacion(e.target.value)} required minLength={5} /><button className="boton-secundario">Registrar observación</button></form> : <p className="text-sm text-gray-500">Documento conforme.</p>)}
          {d.tramite_id && <p className="mt-3 text-sm">Trámite: <Link className="boton-enlace" to={`/app/tramites/${d.tramite_id}`}>ver expediente</Link></p>}
        </Tarjeta>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Versiones"><ul className="space-y-1 text-sm">{d.versiones.map((v: any) => <li key={v.id}>{v.id === d.id ? <b>v{v.version} (actual)</b> : <Link className="boton-enlace" to={`/app/documentos/${v.id}`}>v{v.version}</Link>} · {v.nombre_original} · {fechaHora(v.creado_en)}</li>)}</ul></Tarjeta>
        <Tarjeta titulo="Posibles duplicados"><p className="mb-2 text-xs text-gray-500">Archivos con idéntico contenido (misma huella SHA-256).</p>
          {!d.duplicados.length ? <p className="text-sm text-gray-500">No se detectaron duplicados.</p> : <><p className="text-sm">{d.duplicados.length} archivo(s) idéntico(s).</p><ul className="mt-1 max-h-32 space-y-1 overflow-y-auto text-sm">{d.duplicados.slice(0, 10).map((x: any) => <li key={x.id}><Link className="boton-enlace" to={`/app/documentos/${x.id}`}>{x.nombre_original}</Link> (trámite {x.tramite_id})</li>)}</ul></>}</Tarjeta>
      </div>
      <Tarjeta className="mt-4" titulo="Texto extraído"><pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-superficie p-3 text-xs">{d.texto_extraido || 'No se extrajo texto de este documento.'}</pre></Tarjeta>
    </div>
  );
}
