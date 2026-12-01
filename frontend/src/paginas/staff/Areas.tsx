import { FormEvent, useState } from 'react';
import { Alerta, Avatar, Cargando, EncabezadoPagina, Indicador, Insignia, Modal, Pestanas, Tabla, Tarjeta } from '../../componentes/basicos';
import { Entrada, Selector } from '../../componentes/formularios';
import { GraficoBarras } from '../../componentes/graficos';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { numero } from '../../utilidades/formato';

export default function Areas() {
  const { puede } = useAutenticacion();
  const gestionar = puede('areas.gestionar');
  const [vista, setVista] = useState('areas');
  const areas = usarDatos(() => api.get<any[]>('/areas'));
  const carga = usarDatos(() => api.get<any>('/areas/carga-laboral'));
  const personal = usarDatos(() => api.get<any[]>('/areas/trabajadores'));
  const [modal, setModal] = useState<null | 'area' | 'trabajador'>(null);
  const [f, setF] = useState<any>({});
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const abrir = (tipo: 'area' | 'trabajador', inicial: any = {}) => { setF(tipo === 'area' ? { activa: true, capacidad_diaria: 20, ...inicial } : { activo: true, ...inicial }); setError(null); setModal(tipo); };
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      if (modal === 'area') {
        const cuerpo = { nombre: f.nombre, sigla: f.sigla, descripcion: f.descripcion || null, capacidad_diaria: Number(f.capacidad_diaria), activa: !!f.activa };
        f.id ? await api.put(`/areas/${f.id}`, cuerpo) : await api.post('/areas', cuerpo);
      } else {
        const cuerpo = { area_id: Number(f.area_id), nombres: f.nombres, apellidos: f.apellidos, documento_identidad: f.documento_identidad, cargo: f.cargo, correo: f.correo || null, activo: !!f.activo };
        f.id ? await api.put(`/areas/trabajadores/${f.id}`, cuerpo) : await api.post('/areas/trabajadores', cuerpo);
      }
      setModal(null); setMsg('Cambios guardados'); areas.recargar(); personal.recargar(); carga.recargar();
    } catch (err) { setError(mensajeDeError(err)); }
  };
  const distribuir = async (id: number) => {
    setMsg(null);
    try { const r = await api.post<any>(`/areas/${id}/distribuir`); setMsg(r.mensaje ?? 'Distribución de carga ejecutada'); carga.recargar(); personal.recargar(); }
    catch (err) { setMsg(mensajeDeError(err)); }
  };

  return (
    <div>
      <EncabezadoPagina titulo="Áreas y personal" descripcion="Carga de trabajo calculada desde los trámites asignados." acciones={gestionar ? <><button className="boton-secundario" onClick={() => abrir('area')}>Nueva área</button><button className="boton-primario" onClick={() => abrir('trabajador')}>Nuevo trabajador</button></> : undefined} />
      {msg && <div className="mb-3"><Alerta tipo="info" alCerrar={() => setMsg(null)}>{msg}</Alerta></div>}
      <Pestanas valor={vista} alCambiar={setVista} opciones={[{ id: 'areas', titulo: 'Áreas' }, { id: 'personal', titulo: 'Personal' }, { id: 'carga', titulo: 'Carga laboral' }]} />
      {vista === 'areas' && areas.datos && <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Indicador tono="oro" titulo="Áreas activas" valor={areas.datos.filter((a) => a.activa).length} /><Indicador tono="oscuro" titulo="Personal asignado" valor={areas.datos.reduce((n, a) => n + Number(a.trabajadores), 0)} /><Indicador titulo="Capacidad diaria total" valor={areas.datos.reduce((n, a) => n + Number(a.capacidad_diaria), 0)} /></div>}
      {vista === 'areas' && (areas.cargando && !areas.datos ? <Cargando /> : <Tabla vacio={!areas.datos?.length}><thead><tr><th>Sigla</th><th>Nombre</th><th>Jefe</th><th>Personal</th><th>Capacidad diaria</th><th>Estado</th>{gestionar && <th>Acciones</th>}</tr></thead>
        <tbody>{areas.datos?.map((a) => <tr key={a.id}><td className="font-medium">{a.sigla}</td><td>{a.nombre}</td><td>{a.jefe ?? '—'}</td><td><span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-oro-500 px-2 text-sm font-semibold text-white">{a.trabajadores}</span></td><td>{a.capacidad_diaria} trámites/día</td><td><Insignia clase={a.activa ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}>{a.activa ? 'Activa' : 'Inactiva'}</Insignia></td>{gestionar && <td><button className="boton-enlace mr-3" onClick={() => abrir('area', a)}>Editar</button><button className="boton-enlace" onClick={() => distribuir(a.id)}>Redistribuir carga</button></td>}</tr>)}</tbody></Tabla>)}
      {vista === 'personal' && (personal.cargando && !personal.datos ? <Cargando /> : <Tabla vacio={!personal.datos?.length}><thead><tr><th>Nombre</th><th>Cargo</th><th>Área</th><th>Abiertos</th><th>Estado</th>{gestionar && <th>Acciones</th>}</tr></thead>
        <tbody>{personal.datos?.map((w) => <tr key={w.id}><td><span className="flex items-center gap-3"><Avatar nombre={`${w.nombres} ${w.apellidos}`} tam={34} />{w.apellidos}, {w.nombres}</span></td><td>{w.cargo}</td><td>{w.area}</td><td>{w.tramites_abiertos}</td><td><Insignia clase={w.activo ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}>{w.activo ? 'Activo' : 'Inactivo'}</Insignia></td>{gestionar && <td><button className="boton-enlace" onClick={() => abrir('trabajador', w)}>Editar</button></td>}</tr>)}</tbody></Tabla>)}
      {vista === 'carga' && (carga.cargando && !carga.datos ? <Cargando /> : carga.datos && <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Trámites abiertos por área"><GraficoBarras datos={carga.datos.areas} clave="sigla" valor="abiertos" /></Tarjeta>
        <Tarjeta titulo="Detalle por área"><Tabla><thead><tr><th>Área</th><th>Abiertos</th><th>Retrasados</th><th>Finalizados</th><th>Días prom.</th></tr></thead><tbody>{carga.datos.areas.map((a: any) => <tr key={a.id}><td>{a.nombre}</td><td>{a.abiertos}</td><td>{a.retrasados}</td><td>{a.finalizados}</td><td>{a.promedio_dias === null ? '—' : numero(a.promedio_dias)}</td></tr>)}</tbody></Tabla></Tarjeta>
      </div>)}
      <Modal abierto={modal === 'area'} titulo={f.id ? 'Editar área' : 'Nueva área'} alCerrar={() => setModal(null)}>
        <form onSubmit={guardar} className="space-y-3">{error && <Alerta>{error}</Alerta>}
          <Entrada etiqueta="Nombre" value={f.nombre ?? ''} onChange={campo('nombre')} required /><Entrada etiqueta="Sigla" value={f.sigla ?? ''} onChange={campo('sigla')} required maxLength={12} />
          <Entrada etiqueta="Descripción" value={f.descripcion ?? ''} onChange={campo('descripcion')} /><Entrada etiqueta="Capacidad diaria (trámites)" type="number" min={1} value={f.capacidad_diaria ?? 20} onChange={campo('capacidad_diaria')} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Área activa</label>
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(null)}>Cancelar</button><button className="boton-primario">Guardar</button></div></form>
      </Modal>
      <Modal abierto={modal === 'trabajador'} titulo={f.id ? 'Editar trabajador' : 'Nuevo trabajador'} alCerrar={() => setModal(null)}>
        <form onSubmit={guardar} className="space-y-3">{error && <Alerta>{error}</Alerta>}
          <Selector etiqueta="Área" value={f.area_id ?? ''} onChange={campo('area_id')} required vacio="Seleccione…" opciones={(areas.datos ?? []).map((a) => ({ valor: a.id, texto: a.nombre }))} />
          <Entrada etiqueta="Nombres" value={f.nombres ?? ''} onChange={campo('nombres')} required /><Entrada etiqueta="Apellidos" value={f.apellidos ?? ''} onChange={campo('apellidos')} required />
          <Entrada etiqueta="DNI (8 dígitos)" value={f.documento_identidad ?? ''} onChange={campo('documento_identidad')} required maxLength={8} /><Entrada etiqueta="Cargo" value={f.cargo ?? ''} onChange={campo('cargo')} required /><Entrada etiqueta="Correo" type="email" value={f.correo ?? ''} onChange={campo('correo')} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Trabajador activo</label>
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(null)}>Cancelar</button><button className="boton-primario">Guardar</button></div></form>
      </Modal>
    </div>
  );
}
