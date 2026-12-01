import { useState } from 'react';
import { Alerta, Avatar, Cargando, EncabezadoPagina, Insignia, Paginador, Tabla } from '../../componentes/basicos';
import { BuscadorTexto, FiltroSelector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { api } from '../../servicios/api';
import { fechaHora, humanizar } from '../../utilidades/formato';

export default function Auditoria() {
  const [f, setF] = useState({ entidad: '', accion: '', usuario: '' });
  const [pagina, setPagina] = useState(1);
  const { datos: filtros } = usarDatos(() => api.get<{ entidades: string[]; acciones: string[] }>('/auditoria/filtros'));
  const { datos, cargando, error } = usarDatos(() => api.get<any>('/auditoria', { ...f, pagina, limite: 25 }), [f.entidad, f.accion, f.usuario, pagina]);
  const poner = (k: string) => (v: string) => { setF({ ...f, [k]: v }); setPagina(1); };
  return (
    <div>
      <EncabezadoPagina titulo="Auditoría" descripcion="Registro inalterable de acciones sensibles: quién, qué, cuándo y desde qué dirección IP. Las contraseñas nunca se registran." />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm">
        <BuscadorTexto valor={f.usuario} alCambiar={poner('usuario')} placeholder="Correo del usuario" />
        <FiltroSelector etiqueta="Entidad" valor={f.entidad} alCambiar={poner('entidad')} opciones={(filtros?.entidades ?? []).map((e) => ({ valor: e, texto: humanizar(e) }))} vacio="Todas las entidades" />
        <FiltroSelector etiqueta="Acción" valor={f.accion} alCambiar={poner('accion')} opciones={(filtros?.acciones ?? []).map((e) => ({ valor: e, texto: humanizar(e) }))} vacio="Todas las acciones" />
      </div>
      {error && <Alerta>{error}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <>
        <Tabla vacio={!datos.datos.length}><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Identificador</th><th>IP</th><th>Cambios</th></tr></thead>
          <tbody>{datos.datos.map((a: any) => <tr key={a.id}><td className="whitespace-nowrap">{fechaHora(a.fecha)}</td><td><span className="flex items-center gap-2"><Avatar nombre={a.usuario_correo ?? 'anonimo'} tam={28} />{a.usuario_correo ?? 'anónimo'}</span></td><td><Insignia clase="bg-[#f3ecd2] text-[#7a5a05]">{humanizar(a.accion)}</Insignia></td><td>{humanizar(a.entidad)}</td><td>{a.entidad_id ?? '—'}</td><td>{a.direccion_ip}</td><td className="max-w-xs truncate font-mono text-xs" title={a.cambios ? JSON.stringify(a.cambios) : ''}>{a.cambios ? JSON.stringify(a.cambios) : ''}</td></tr>)}</tbody></Tabla>
        <Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
    </div>
  );
}
