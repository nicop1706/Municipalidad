import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, Insignia, Pestanas, Tabla } from '../../componentes/basicos';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaHora, humanizar } from '../../utilidades/formato';

const claseEnvio: Record<string, string> = { enviado: 'bg-green-100 text-green-800', fallido: 'bg-red-100 text-red-800', omitido: 'bg-gray-100 text-gray-700', pendiente: 'bg-amber-100 text-amber-800' };

export default function Notificaciones({ enPortal = false }: { enPortal?: boolean }) {
  const { puede } = useAutenticacion();
  const [vista, setVista] = useState('mias');
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  const mias = usarDatos(() => api.get<any>('/notificaciones', { limite: 50 }));
  const envios = usarDatos(() => (puede('notificaciones.ver') && !enPortal ? api.get<any>('/notificaciones/registro-envios') : Promise.resolve(null)));
  const marcar = async (id: number) => { await api.post(`/notificaciones/${id}/leida`).catch(() => undefined); mias.recargar(); };
  const todas = async () => { await api.post('/notificaciones/marcar-todas').catch(() => undefined); mias.recargar(); };
  const revisar = async () => { setMsg(null); try { const r = await api.post<any>('/notificaciones/ejecutar-revision'); setMsg({ t: 'exito', m: `Revisión ejecutada: ${r.avisos_por_vencer ?? 0} aviso(s) por vencer, ${r.avisos_retrasados ?? 0} por retraso` }); envios.recargar(); mias.recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  return (
    <div>
      <EncabezadoPagina titulo="Notificaciones" descripcion="Se generan en el sistema y, si el correo está configurado, también por correo electrónico. El registro de envíos muestra el resultado real de cada intento." acciones={<>{puede('notificaciones.ver') && !enPortal && <button className="boton-secundario" onClick={revisar}>Revisar vencimientos ahora</button>}<button className="boton-secundario" onClick={todas}>Marcar todas como leídas</button></>} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      {!enPortal && puede('notificaciones.ver') && <Pestanas valor={vista} alCambiar={setVista} opciones={[{ id: 'mias', titulo: 'Mis notificaciones' }, { id: 'envios', titulo: 'Registro de envíos' }]} />}
      {vista === 'mias' && (mias.cargando && !mias.datos ? <Cargando /> : (
        <Tabla vacio={!mias.datos?.datos.length}><thead><tr><th>Fecha</th><th>Notificación</th><th>Canal</th><th /></tr></thead>
          <tbody>{mias.datos?.datos.map((n: any) => <tr key={n.id} className={n.leida ? '' : 'bg-institucional-50/50'}><td className="whitespace-nowrap">{!n.leida && <span aria-label="No leída" className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-oro-500" />}{fechaHora(n.creado_en)}</td><td><b>{n.titulo}</b><span className="block text-xs text-gray-600">{n.mensaje}</span>{n.tramite_id && !enPortal && <Link className="boton-enlace" to={`/app/tramites/${n.tramite_id}`}>Ver trámite</Link>}{n.tramite_id && enPortal && <Link className="boton-enlace" to={`/portal/tramites/${n.tramite_id}`}>Ver trámite</Link>}</td><td>{humanizar(n.canal)}</td><td>{!n.leida && <button className="boton-enlace" onClick={() => marcar(n.id)}>Marcar leída</button>}</td></tr>)}</tbody></Tabla>))}
      {vista === 'envios' && (envios.cargando && !envios.datos ? <Cargando /> : envios.datos && <>
        <div className="mb-3 flex flex-wrap gap-2">{envios.datos.resumen.map((r: any, i: number) => <span key={i} className="rounded-full bg-white px-3 py-1.5 text-xs shadow-sm">{humanizar(r.canal)} · {humanizar(r.estado_envio)}: <b>{r.total}</b></span>)}</div>
        <Tabla vacio={!envios.datos.datos.length}><thead><tr><th>Fecha</th><th>Evento</th><th>Destinatario</th><th>Canal</th><th>Resultado</th><th>Detalle</th></tr></thead>
          <tbody>{envios.datos.datos.map((e: any) => <tr key={e.id}><td className="whitespace-nowrap">{fechaHora(e.creado_en)}</td><td>{humanizar(e.evento)}<span className="block text-xs text-gray-500">{e.titulo}</span></td><td>{e.destinatario ?? '—'}</td><td>{humanizar(e.canal)}</td><td><Insignia clase={claseEnvio[e.estado_envio] ?? 'bg-gray-100'}>{humanizar(e.estado_envio)}</Insignia></td><td className="text-xs">{e.detalle_envio ?? ''}</td></tr>)}</tbody></Tabla></>)}
    </div>
  );
}
