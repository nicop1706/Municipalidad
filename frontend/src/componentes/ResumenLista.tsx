import { ReactNode } from 'react';
import { Indicador } from './basicos';
import { usarDatos } from './usarDatos';
import { api } from '../servicios/api';
import { numero } from '../utilidades/formato';

/** Fila de indicadores de color sobre las listas; se omite sin error si el usuario no tiene acceso al resumen. */
export function ResumenLista({ tipo }: { tipo: 'tramites' | 'ciudadanos' | 'seleccion' }) {
  const { datos } = usarDatos(() => api.get<any>('/panel/resumen').catch(() => null));
  const t = datos?.tramites?.indicadores, s = datos?.seleccion?.indicadores;
  let tiles: ReactNode = null;
  if (tipo === 'tramites' && t) tiles = <>
    <Indicador tono="oro" titulo="Trámites en total" valor={numero(t.total_tramites, 0)} />
    <Indicador tono="oscuro" titulo="En proceso" valor={numero(t.en_proceso, 0)} />
    <Indicador titulo="Retrasados" valor={numero(t.retrasados, 0)} tono="alerta" />
    <Indicador titulo="Críticos" valor={numero(t.criticos, 0)} tono="alerta" />
  </>;
  if (tipo === 'ciudadanos' && t) tiles = <>
    <Indicador tono="oro" titulo="Ciudadanos registrados" valor={numero(t.total_ciudadanos, 0)} />
    <Indicador tono="oscuro" titulo="Trámites registrados" valor={numero(t.total_tramites, 0)} />
    <Indicador titulo="Tiempo medio de atención" valor={`${numero(t.tiempo_promedio_atencion_dias)} d`} />
  </>;
  if (tipo === 'seleccion' && s) tiles = <>
    <Indicador tono="oro" titulo="Convocatorias abiertas" valor={s.convocatorias_abiertas} />
    <Indicador tono="oscuro" titulo="Postulantes" valor={s.total_postulantes} />
    <Indicador titulo="Currículos recibidos" valor={s.curriculos_recibidos} />
    <Indicador titulo="Preseleccionados" valor={s.preseleccionados} />
  </>;
  if (!tiles) return null;
  return <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles}</div>;
}
