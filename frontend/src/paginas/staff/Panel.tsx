import { Link } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, Indicador, InsigniaEstado, Tarjeta } from '../../componentes/basicos';
import { GraficoBarras, GraficoLinea, GraficoTorta } from '../../componentes/graficos';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api } from '../../servicios/api';
import { Tramite } from '../../tipos';
import { etiqueta, ETIQUETAS_ESTADO, fechaCorta, numero } from '../../utilidades/formato';

export default function Panel() {
  const { puede } = useAutenticacion();
  const { datos, cargando, error } = usarDatos(() => api.get<any>('/panel/resumen'));
  const { datos: recientes } = usarDatos(() => (puede('tramites.ver') ? api.get<{ datos: Tramite[] }>('/tramites', { limite: 4 }) : Promise.resolve({ datos: [] as Tramite[] })));
  if (cargando) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'Sin datos'}</Alerta>;
  const t = datos.tramites, s = datos.seleccion;
  return (
    <div>
      <EncabezadoPagina titulo="Panel de control" descripcion="Indicadores calculados en tiempo real desde la base de datos." />
      {t && <>
        <div className="grid gap-4 md:grid-cols-3">
          <Indicador tono="oro" titulo="Trámites pendientes" valor={numero(t.indicadores.pendientes, 0)} />
          <Indicador tono="oscuro" titulo="Finalizados" valor={numero(t.indicadores.finalizados, 0)} />
          <Indicador tono="oscuro" titulo="Total de trámites" valor={numero(t.indicadores.total_tramites, 0)} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Indicador titulo="En proceso" valor={numero(t.indicadores.en_proceso, 0)} />
          <Indicador titulo="Críticos" valor={numero(t.indicadores.criticos, 0)} tono="alerta" />
          <Indicador titulo="Retrasados" valor={numero(t.indicadores.retrasados, 0)} tono="alerta" />
          <Indicador titulo="Tiempo medio" valor={`${numero(t.indicadores.tiempo_promedio_atencion_dias)} d`} />
          <Indicador titulo="Ciudadanos" valor={numero(t.indicadores.total_ciudadanos, 0)} />
        </div>
        <div className="mt-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
          <Tarjeta titulo="Últimos trámites" acciones={<Link className="boton-enlace" to="/app/tramites">Ver todos</Link>}>
            {recientes && recientes.datos.length > 0 ? (
              <table className="tabla"><thead><tr><th>Solicitante</th><th>Área</th><th>Estado</th><th>Vence</th></tr></thead><tbody>
                {recientes.datos.map((r) => (
                  <tr key={r.id}><td><Link to={`/app/tramites/${r.id}`} className="flex items-center gap-3"><span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-institucional-500 text-xs font-semibold text-white">{r.ciudadano.split(' ').slice(0, 2).map((x) => x[0]).join('')}</span><span><span className="block font-medium">{r.ciudadano}</span><span className="block text-xs text-gray-500">{r.codigo}</span></span></Link></td><td>{r.area}</td><td><InsigniaEstado estado={r.estado} /></td><td className="whitespace-nowrap font-medium">{fechaCorta(r.fecha_limite)}</td></tr>
                ))}
              </tbody></table>
            ) : <p className="py-8 text-center text-sm text-gray-500">Sin trámites recientes para mostrar.</p>}
          </Tarjeta>
          <Tarjeta titulo="Trámites por mes"><GraficoBarras datos={t.por_mes} clave="mes" alto={230} /></Tarjeta>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.6fr]">
          <Tarjeta titulo="Trámites por estado"><GraficoTorta datos={t.por_estado.map((e: any) => ({ ...e, estado: etiqueta(ETIQUETAS_ESTADO, e.estado) }))} clave="estado" /></Tarjeta>
          <Tarjeta titulo="Tiempo medio de atención por mes (días)"><GraficoLinea datos={t.evolucion_tiempo} clave="mes" series={[{ clave: 'dias', nombre: 'Días' }]} /></Tarjeta>
          <Tarjeta titulo="Trámites abiertos por prioridad"><GraficoTorta porPrioridad datos={t.prioridades.map((e: any) => ({ ...e, prioridad: e.prioridad }))} clave="prioridad" /></Tarjeta>
          <Tarjeta titulo="Trámites por área"><GraficoBarras datos={t.por_area} clave="sigla" /></Tarjeta>
        </div>
      </>}
      {s && puede('convocatorias.ver') && <>
        <h2 className="mb-3 mt-6">Selección de personal</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Indicador titulo="Convocatorias abiertas" valor={s.indicadores.convocatorias_abiertas} />
          <Indicador titulo="Postulantes" valor={s.indicadores.total_postulantes} />
          <Indicador titulo="Currículos recibidos" valor={s.indicadores.curriculos_recibidos} />
          <Indicador titulo="Preseleccionados" valor={s.indicadores.preseleccionados} />
        </div>
        <Tarjeta className="mt-4" titulo="Postulantes por convocatoria"><GraficoBarras datos={s.postulantes_por_convocatoria} clave="codigo" /></Tarjeta>
      </>}
    </div>
  );
}
