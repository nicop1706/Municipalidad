import { FormEvent, useState } from 'react';
import { Alerta, Avatar, Cargando, EncabezadoPagina, Insignia, Modal, Pestanas, Tabla, Tarjeta } from '../../componentes/basicos';
import { BuscadorTexto, Entrada, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { Area, Categoria } from '../../tipos';
import { ETIQUETAS_ROL, etiqueta, fechaHora } from '../../utilidades/formato';

function Usuarios() {
  const [busqueda, setBusqueda] = useState('');
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any>('/usuarios', { busqueda, limite: 50 }), [busqueda]);
  const { datos: roles } = usarDatos(() => api.get<any>('/usuarios/roles'));
  const [modal, setModal] = useState(false);
  const [f, setF] = useState<any>({});
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const abrir = (u?: any) => { setF(u ? { id: u.id, correo: u.correo, nombres: u.nombres, apellidos: u.apellidos, activo: !!u.activo, rol: u.roles[0] } : { activo: true, rol: 'personal_administrativo' }); setErr(null); setModal(true); };
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    try {
      if (f.id) await api.put(`/usuarios/${f.id}`, { nombres: f.nombres, apellidos: f.apellidos, roles: [f.rol], activo: f.activo });
      else await api.post('/usuarios', { correo: f.correo, nombres: f.nombres, apellidos: f.apellidos, contrasena: f.contrasena, roles: [f.rol] });
      setModal(false); setMsg('Usuario guardado'); recargar();
    } catch (x) { setErr(mensajeDeError(x)); }
  };
  const accion = async (fn: () => Promise<unknown>, ok: string) => { setMsg(null); try { await fn(); setMsg(ok); recargar(); } catch (x) { setMsg(mensajeDeError(x)); } };
  const nueva = (id: number) => { const c = window.prompt('Nueva contraseña temporal (mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo):'); if (c) accion(() => api.post(`/usuarios/${id}/restablecer-contrasena`, { contrasena: c }), 'Contraseña restablecida; se cerraron las sesiones activas del usuario'); };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[22px] bg-white p-3 shadow-sm"><BuscadorTexto valor={busqueda} alCambiar={setBusqueda} placeholder="Nombre o correo" /><button className="boton-primario" onClick={() => abrir()}>Nuevo usuario</button></div>
      {msg && <div className="mb-3"><Alerta tipo="info" alCerrar={() => setMsg(null)}>{msg}</Alerta></div>}{error && <Alerta>{error}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <Tabla vacio={!datos.datos.length}><thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th>Acciones</th></tr></thead>
        <tbody>{datos.datos.map((u: any) => <tr key={u.id}><td><span className="flex items-center gap-3"><Avatar nombre={`${u.nombres} ${u.apellidos}`} tam={38} /><span><span className="block font-medium">{u.apellidos}, {u.nombres}</span><span className="block text-xs text-gray-500">{u.correo}</span></span></span></td><td>{u.roles.map((r: string) => etiqueta(ETIQUETAS_ROL, r)).join(', ')}</td><td>{u.bloqueado_hasta && new Date(u.bloqueado_hasta) > new Date() ? <Insignia clase="bg-red-100 text-red-800">bloqueado</Insignia> : u.activo ? <Insignia clase="bg-green-100 text-green-800">activo</Insignia> : <Insignia clase="bg-gray-200 text-gray-700">inactivo</Insignia>}</td><td>{fechaHora(u.ultimo_acceso)}</td>
          <td className="whitespace-nowrap"><button className="boton-enlace mr-3" onClick={() => abrir(u)}>Editar</button><button className="boton-enlace mr-3" onClick={() => nueva(u.id)}>Restablecer clave</button><button className="boton-enlace" onClick={() => accion(() => api.post(`/usuarios/${u.id}/desbloquear`), 'Usuario desbloqueado')}>Desbloquear</button></td></tr>)}</tbody></Tabla>}
      <Modal abierto={modal} titulo={f.id ? 'Editar usuario' : 'Nuevo usuario'} alCerrar={() => setModal(false)}>
        <form onSubmit={guardar} className="space-y-3">{err && <Alerta>{err}</Alerta>}
          <Entrada etiqueta="Correo" type="email" value={f.correo ?? ''} onChange={(e) => setF({ ...f, correo: e.target.value })} required disabled={!!f.id} />
          <div className="grid grid-cols-2 gap-3"><Entrada etiqueta="Nombres" value={f.nombres ?? ''} onChange={(e) => setF({ ...f, nombres: e.target.value })} required /><Entrada etiqueta="Apellidos" value={f.apellidos ?? ''} onChange={(e) => setF({ ...f, apellidos: e.target.value })} required /></div>
          <Selector etiqueta="Rol" value={f.rol ?? ''} onChange={(e) => setF({ ...f, rol: e.target.value })} opciones={(roles?.roles ?? []).map((r: any) => ({ valor: r.codigo, texto: r.nombre }))} />
          {!f.id && <Entrada etiqueta="Contraseña inicial" type="password" autoComplete="new-password" value={f.contrasena ?? ''} onChange={(e) => setF({ ...f, contrasena: e.target.value })} required ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." />}
          {f.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />Usuario activo</label>}
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(false)}>Cancelar</button><button className="boton-primario">Guardar</button></div></form>
      </Modal>
    </div>
  );
}

function Roles() {
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any>('/usuarios/roles'));
  const [sel, setSel] = useState('');
  const [permisos, setPermisos] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  if (cargando && !datos) return <Cargando />;
  if (error || !datos) return <Alerta>{error}</Alerta>;
  const rol = datos.roles.find((r: any) => String(r.id) === sel);
  const elegir = (id: string) => { setSel(id); setMsg(null); const r = datos.roles.find((x: any) => String(x.id) === id); setPermisos(r ? [...r.permisos] : []); };
  const guardar = async () => { try { await api.put(`/usuarios/roles/${sel}/permisos`, { permisos }); setMsg({ t: 'exito', m: 'Permisos actualizados' }); recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  return (
    <div className="space-y-3">
      <Selector etiqueta="Rol" value={sel} onChange={(e) => elegir(e.target.value)} vacio="Seleccione un rol…" opciones={datos.roles.map((r: any) => ({ valor: r.id, texto: `${r.nombre} (${r.permisos.length} permisos)` }))} />
      {msg && <Alerta tipo={msg.t}>{msg.m}</Alerta>}
      {rol && <Tarjeta titulo={rol.nombre} acciones={<button className="boton-primario" onClick={guardar}>Guardar permisos</button>}>
        <p className="mb-3 text-sm text-gray-500">{rol.descripcion}</p>
        <div className="grid gap-1 sm:grid-cols-2">{datos.permisos.map((p: any) => <label key={p.codigo} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={permisos.includes(p.codigo)} onChange={(e) => setPermisos(e.target.checked ? [...permisos, p.codigo] : permisos.filter((x) => x !== p.codigo))} /><span><span className="font-mono text-xs">{p.codigo}</span><span className="block text-xs text-gray-500">{p.descripcion}</span></span></label>)}</div></Tarjeta>}
    </div>
  );
}

function Categorias() {
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<Categoria[]>('/tramites/categorias'));
  const { datos: areas } = usarDatos(() => api.get<Area[]>('/areas').catch(() => [] as Area[]));
  const [f, setF] = useState<any | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const abrir = (c?: Categoria) => { setErr(null); setF(c ? { ...c, activa: !!c.activa } : { plazo_dias: 10, complejidad_base: 2, documentos_requeridos: 1, activa: true }); };
  const guardar = async (e: FormEvent) => {
    e.preventDefault(); setErr(null);
    const cuerpo = { nombre: f.nombre, descripcion: f.descripcion || null, area_id: Number(f.area_id), plazo_dias: Number(f.plazo_dias), complejidad_base: Number(f.complejidad_base), documentos_requeridos: Number(f.documentos_requeridos), activa: !!f.activa };
    try { f.id ? await api.put(`/configuracion/categorias/${f.id}`, cuerpo) : await api.post('/configuracion/categorias', cuerpo); setF(null); recargar(); } catch (x) { setErr(mensajeDeError(x)); }
  };
  const c = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (cargando && !datos) return <Cargando />;
  return (
    <div>
      <div className="mb-3 flex justify-end"><button className="boton-primario" onClick={() => abrir()}>Nueva categoría</button></div>
      {error && <Alerta>{error}</Alerta>}
      <Tabla vacio={!datos?.length}><thead><tr><th>Categoría</th><th>Área</th><th>Plazo</th><th>Complejidad</th><th>Documentos</th><th>Estado</th><th /></tr></thead><tbody>{datos?.map((x) => <tr key={x.id}><td>{x.nombre}</td><td>{x.area}</td><td>{x.plazo_dias} d</td><td>{x.complejidad_base}/5</td><td>{x.documentos_requeridos}</td><td>{x.activa ? 'Activa' : 'Inactiva'}</td><td><button className="boton-enlace" onClick={() => abrir(x)}>Editar</button></td></tr>)}</tbody></Tabla>
      <Modal abierto={!!f} titulo={f?.id ? 'Editar categoría' : 'Nueva categoría'} alCerrar={() => setF(null)}>
        {f && <form onSubmit={guardar} className="space-y-3">{err && <Alerta>{err}</Alerta>}
          <Entrada etiqueta="Nombre" value={f.nombre ?? ''} onChange={c('nombre')} required /><Entrada etiqueta="Descripción" value={f.descripcion ?? ''} onChange={c('descripcion')} />
          <Selector etiqueta="Área responsable" value={f.area_id ?? ''} onChange={c('area_id')} required vacio="Seleccione…" opciones={(areas ?? []).map((a) => ({ valor: a.id, texto: a.nombre }))} />
          <div className="grid grid-cols-3 gap-3"><Entrada etiqueta="Plazo (días)" type="number" min={1} value={f.plazo_dias} onChange={c('plazo_dias')} /><Entrada etiqueta="Complejidad (1-5)" type="number" min={1} max={5} value={f.complejidad_base} onChange={c('complejidad_base')} /><Entrada etiqueta="Documentos" type="number" min={0} value={f.documentos_requeridos} onChange={c('documentos_requeridos')} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />Categoría activa</label>
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setF(null)}>Cancelar</button><button className="boton-primario">Guardar</button></div></form>}
      </Modal>
    </div>
  );
}

function Parametros() {
  const { datos, cargando, error, recargar } = usarDatos(() => api.get<any[]>('/configuracion/parametros'));
  const [valores, setValores] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  if (cargando && !datos) return <Cargando />;
  if (error) return <Alerta>{error}</Alerta>;
  const guardar = async () => { try { await api.put('/configuracion/parametros', valores); setValores({}); setMsg({ t: 'exito', m: 'Parámetros guardados' }); recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  return (
    <div className="space-y-3">{msg && <Alerta tipo={msg.t}>{msg.m}</Alerta>}
      {datos?.map((p) => <div key={p.clave} className="grid items-center gap-2 sm:grid-cols-3"><div><p className="font-mono text-xs">{p.clave}</p><p className="text-xs text-gray-500">{p.descripcion}</p></div><div className="sm:col-span-2"><input aria-label={p.clave} className="campo" value={valores[p.clave] ?? p.valor} onChange={(e) => setValores({ ...valores, [p.clave]: e.target.value })} /></div></div>)}
      <div className="flex justify-end"><button className="boton-primario" disabled={!Object.keys(valores).length} onClick={guardar}>Guardar cambios</button></div></div>
  );
}

export default function Configuracion() {
  const { puede } = useAutenticacion();
  const opciones = [
    ...(puede('usuarios.gestionar') ? [{ id: 'usuarios', titulo: 'Usuarios' }, { id: 'roles', titulo: 'Roles y permisos' }] : []),
    ...(puede('configuracion.gestionar') ? [{ id: 'categorias', titulo: 'Categorías de trámites' }, { id: 'parametros', titulo: 'Parámetros' }] : []),
  ];
  const [vista, setVista] = useState(opciones[0]?.id ?? '');
  return (
    <div>
      <EncabezadoPagina titulo="Configuración" descripcion="Los cambios quedan registrados en la auditoría." />
      <Pestanas valor={vista} alCambiar={setVista} opciones={opciones} />
      {vista === 'usuarios' && <Usuarios />}{vista === 'roles' && <Roles />}{vista === 'categorias' && <Categorias />}{vista === 'parametros' && <Parametros />}
    </div>
  );
}
