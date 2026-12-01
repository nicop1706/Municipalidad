import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alerta, Avatar, Cargando, EncabezadoPagina, InsigniaEstado, InsigniaPrioridad, Paginador, Tabla } from '../../componentes/basicos';
import { ResumenLista } from '../../componentes/ResumenLista';
import { BuscadorTexto, FiltroSelector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api } from '../../servicios/api';
import { Area, Categoria, Pagina, Tramite } from '../../tipos';
import { ETIQUETAS_ESTADO, ETIQUETAS_PRIORIDAD, fechaCorta, porcentaje } from '../../utilidades/formato';

export const OPCIONES_ESTADO = Object.entries(ETIQUETAS_ESTADO).slice(0, 8).map(([valor, texto]) => ({ valor, texto }));
export const OPCIONES_PRIORIDAD = Object.entries(ETIQUETAS_PRIORIDAD).map(([valor, texto]) => ({ valor, texto }));

export function BarraRiesgo({ valor }: { valor: number | null }) {
  if (valor === null) return <span className="text-xs text-gray-400">Sin predicción</span>;
  const v = Math.max(0, Math.min(1, Number(valor))), color = v >= 0.6 ? '#d94a3a' : v >= 0.3 ? '#e7b93f' : '#43b86b';
  return (
    <span className="flex min-w-[110px] items-center gap-2" title={`Riesgo de retraso estimado: ${porcentaje(v)}`}>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-institucional-100"><span className="block h-full rounded-full" style={{ width: `${Math.max(6, v * 100)}%`, background: color }} /></span>
      <span className="w-10 text-right text-xs font-semibold">{porcentaje(v)}</span>
    </span>
  );
}

export function TablaTramites({ filas, mostrarSugerencia = true }: { filas: Tramite[]; mostrarSugerencia?: boolean }) {
  return (
    <Tabla vacio={!filas.length}>
      <thead><tr><th>Código</th><th>Asunto</th><th>Ciudadano</th><th>Área</th><th>Estado</th><th>Prioridad</th><th>Vence</th>{mostrarSugerencia && <th>Riesgo de retraso</th>}</tr></thead>
      <tbody>{filas.map((t) => {
        const vencido = t.dias_restantes < 0 && t.estado !== 'finalizado';
        return (
        <tr key={t.id}>
          <td className="whitespace-nowrap"><Link className="rounded-full bg-institucional-50 px-3 py-1 text-[13px] font-semibold text-institucional-700 hover:bg-institucional-100" to={`/app/tramites/${t.id}`}>{t.codigo.replace('TR-2026-', 'N.° ')}</Link></td>
          <td className="max-w-xs"><span className="line-clamp-2 font-medium">{t.asunto}</span><span className="text-xs text-gray-500">{t.categoria}</span></td>
          <td><span className="flex items-center gap-2"><Avatar nombre={t.ciudadano} tam={30} />{t.ciudadano}</span></td><td>{t.area}</td><td><InsigniaEstado estado={t.estado} /></td>
          <td><InsigniaPrioridad prioridad={t.prioridad} />{t.prioridad_manual ? <span className="ml-1 text-[11px] text-gray-500">(manual)</span> : null}</td>
          <td className="whitespace-nowrap"><span className="block font-medium">{fechaCorta(t.fecha_limite)}</span><span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] ${vencido ? 'bg-[#fde2e0] text-[#a3271b]' : t.estado === 'finalizado' ? 'bg-emerald-100 text-emerald-800' : 'bg-institucional-50 text-gray-600'}`}>{t.estado === 'finalizado' ? 'Finalizado' : t.dias_restantes < 0 ? `${-t.dias_restantes} d de retraso` : `${t.dias_restantes} d restantes`}</span></td>
          {mostrarSugerencia && <td><BarraRiesgo valor={t.riesgo_retraso} />{t.es_anomalia ? <span className="mt-1 inline-block rounded-full bg-[#ece6f5] px-2 py-0.5 text-[11px] text-[#5b3f8c]">anomalía</span> : null}</td>}
        </tr>);
      })}</tbody>
    </Tabla>
  );
}

export default function Tramites() {
  const { puede } = useAutenticacion();
  const [params, setParams] = useSearchParams();
  const [pagina, setPagina] = useState(1);
  const filtros = { busqueda: params.get('busqueda') ?? '', estado: params.get('estado') ?? '', prioridad: params.get('prioridad') ?? '', area_id: params.get('area_id') ?? '', retrasados: params.get('retrasados') ?? '' };
  const poner = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n); setPagina(1); };
  const { datos, cargando, error } = usarDatos(() => api.get<Pagina<Tramite>>('/tramites', { ...filtros, pagina, limite: 15 }), [params.toString(), pagina]);
  const { datos: areas } = usarDatos(() => api.get<Area[]>('/areas').catch(() => [] as Area[]));
  return (
    <div>
      <EncabezadoPagina titulo="Trámites" descripcion="Listado de expedientes según su alcance de áreas." acciones={puede('tramites.crear') ? <Link to="/app/tramites/nuevo" className="boton-primario"><Plus className="h-4 w-4" />Nuevo trámite</Link> : undefined} />
      <ResumenLista tipo="tramites" />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-[22px] bg-white p-3 shadow-sm">
        <BuscadorTexto valor={filtros.busqueda} alCambiar={(v) => poner('busqueda', v)} placeholder="Código, asunto o ciudadano" />
        <FiltroSelector etiqueta="Estado" valor={filtros.estado} alCambiar={(v) => poner('estado', v)} opciones={OPCIONES_ESTADO} vacio="Todos los estados" />
        <FiltroSelector etiqueta="Prioridad" valor={filtros.prioridad} alCambiar={(v) => poner('prioridad', v)} opciones={OPCIONES_PRIORIDAD} vacio="Todas las prioridades" />
        <FiltroSelector etiqueta="Área" valor={filtros.area_id} alCambiar={(v) => poner('area_id', v)} opciones={(areas ?? []).map((a) => ({ valor: a.id, texto: a.nombre }))} vacio="Todas las áreas" />
        <FiltroSelector etiqueta="Vencimiento" valor={filtros.retrasados} alCambiar={(v) => poner('retrasados', v)} opciones={[{ valor: 'true', texto: 'Solo retrasados' }]} vacio="Todos" />
      </div>
      {error && <Alerta>{error}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <><TablaTramites filas={datos.datos} /><Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
    </div>
  );
}
export type { Categoria };
