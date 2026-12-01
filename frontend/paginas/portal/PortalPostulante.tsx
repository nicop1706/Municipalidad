import { FormEvent, useState } from 'react';
import { Alerta, Cargando, EncabezadoPagina, EstadoVacio, InsigniaEstado, Tabla, Tarjeta } from '../../componentes/basicos';
import { usarDatos } from '../../componentes/usarDatos';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, fechaHora, humanizar } from '../../utilidades/formato';

export function MisPostulaciones() {
  const { datos, cargando, error } = usarDatos(() => api.get<any[]>('/portal-postulante/postulaciones'));
  const [abierta, setAbierta] = useState<number | null>(null);
  const [historial, setHistorial] = useState<any[]>([]);
  const [errorH, setErrorH] = useState<string | null>(null);
  const ver = async (id: number) => { setErrorH(null); if (abierta === id) { setAbierta(null); return; } try { setHistorial(await api.get(`/portal-postulante/postulaciones/${id}/historial`)); setAbierta(id); } catch (e) { setErrorH(mensajeDeError(e)); } };
  if (cargando) return <Cargando />;
  return (
    <div>
      <EncabezadoPagina titulo="Mis postulaciones" descripcion="El proceso es evaluado por personas. Cualquier porcentaje del sistema es solo una ayuda de revisión y no es una probabilidad de ser contratado." />
      {(error || errorH) && <Alerta>{error ?? errorH}</Alerta>}
      {!datos?.length ? <EstadoVacio titulo="Aún no ha postulado" detalle="Revise las convocatorias abiertas y suba su currículo." /> : (
        <Tabla><thead><tr><th>Convocatoria</th><th>Estado</th><th>Cierre</th><th>Currículo</th><th /></tr></thead>
          <tbody>{datos.map((p) => <><tr key={p.id}><td>{p.codigo} · {p.puesto}</td><td><InsigniaEstado estado={p.estado} /></td><td>{fechaCorta(p.fecha_cierre)}</td><td>{p.curriculo}</td><td><button className="boton-enlace" onClick={() => ver(p.id)}>{abierta === p.id ? 'Ocultar' : 'Ver historial'}</button></td></tr>
            {abierta === p.id && <tr key={`h${p.id}`}><td colSpan={5}><ol className="space-y-1 border-l-2 border-institucional-200 pl-4 text-sm">{historial.map((h, i) => <li key={i}><b>{humanizar(h.estado_nuevo)}</b> <span className="text-xs text-gray-500">{fechaHora(h.fecha)}</span></li>)}</ol></td></tr>}</>)}</tbody></Tabla>)}
    </div>
  );
}

export function ConvocatoriasPostulante() {
  const { datos, cargando, error } = usarDatos(() => api.get<any[]>('/publico/convocatorias'));
  const mias = usarDatos(() => api.get<any[]>('/portal-postulante/postulaciones'));
  const [sel, setSel] = useState<number | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); if (!archivo || !sel) return; setEnviando(true); setMsg(null);
    try { const f = new FormData(); f.append('archivo', archivo); f.append('convocatoria_id', String(sel)); await api.subir('/portal-postulante/postulaciones', f); setMsg({ t: 'exito', m: 'Postulación registrada. Su currículo será revisado por el equipo de selección.' }); setSel(null); setArchivo(null); mias.recargar(); }
    catch (err) { setMsg({ t: 'error', m: mensajeDeError(err) }); } finally { setEnviando(false); }
  };
  if (cargando) return <Cargando />;
  const yaPostule = new Set((mias.datos ?? []).map((p) => p.codigo));
  return (
    <div>
      <EncabezadoPagina titulo="Convocatorias abiertas" descripcion="Suba su currículo en PDF o DOCX. Se evalúa únicamente su relación con los requisitos del puesto." />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}{error && <Alerta>{error}</Alerta>}
      {!datos?.length ? <EstadoVacio titulo="No hay convocatorias abiertas" /> : <div className="space-y-4">{datos.map((c) => (
        <Tarjeta key={c.id} titulo={`${c.puesto} (${c.codigo})`} acciones={<span className="text-xs text-gray-500">Cierra el {fechaCorta(c.fecha_cierre)}</span>}>
          <p className="text-sm text-gray-600">{c.descripcion}</p>
          <ul className="mt-2 list-inside list-disc text-sm">{c.requisitos.map((r: any, i: number) => <li key={i}>{humanizar(r.tipo)}: {r.descripcion}{r.obligatorio ? ' (obligatorio)' : ''}</li>)}</ul>
          {yaPostule.has(c.codigo) ? <p className="mt-3 text-sm text-green-700">Ya postuló a esta convocatoria.</p> : sel === c.id ? (
            <form onSubmit={enviar} className="mt-3 flex flex-wrap items-end gap-2"><div><label className="etiqueta" htmlFor="cvp">Currículo (PDF o DOCX)</label><input id="cvp" type="file" accept=".pdf,.docx" className="campo" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} required /></div><button className="boton-primario" disabled={enviando || !archivo}>{enviando ? 'Enviando…' : 'Enviar postulación'}</button><button type="button" className="boton-secundario" onClick={() => setSel(null)}>Cancelar</button></form>
          ) : <button className="boton-primario mt-3" onClick={() => { setSel(c.id); setMsg(null); }}>Postular</button>}
        </Tarjeta>))}</div>}
    </div>
  );
}
