import { Alerta, Cargando, EncabezadoPagina, Indicador, Tarjeta } from '../../componentes/basicos';
import { GraficoBarras, GraficoLinea } from '../../componentes/graficos';
import { usarDatos } from '../../componentes/usarDatos';
import { api } from '../../servicios/api';
import { fechaHora, numero } from '../../utilidades/formato';

interface Ind {
  generado_en: string; tramites: { total: number; finalizados: number; en_tramite: number; promedio_dias_atencion: number; porcentaje_a_tiempo: number };
  por_area: { nombre: string; total: number; finalizados: number; promedio_dias: number | null }[]; por_mes: { mes: string; total: number }[];
  satisfaccion: { respuestas: number; promedio: number }; convocatorias_abiertas: number; aviso_datos_demostracion?: string;
}

export default function Transparencia() {
  const { datos, cargando, error } = usarDatos(() => api.get<Ind>('/publico/indicadores'));
  if (cargando) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'No se pudieron cargar los indicadores'}</Alerta>;
  return (
    <div>
      <EncabezadoPagina titulo="Transparencia: indicadores de atención" descripcion={`Cifras agregadas, sin datos personales. Generado el ${fechaHora(datos.generado_en)}.`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador titulo="Trámites registrados" valor={numero(datos.tramites.total, 0)} />
        <Indicador titulo="Finalizados" valor={numero(datos.tramites.finalizados, 0)} nota={`${numero(datos.tramites.en_tramite, 0)} en trámite`} />
        <Indicador titulo="Finalizados dentro del plazo" valor={`${numero(datos.tramites.porcentaje_a_tiempo, 0)}%`} />
        <Indicador titulo="Satisfacción promedio" valor={datos.satisfaccion.respuestas ? `${numero(datos.satisfaccion.promedio)} / 5` : '—'} nota={`${datos.satisfaccion.respuestas} respuesta(s)`} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Trámites registrados por mes"><GraficoLinea datos={datos.por_mes} clave="mes" series={[{ clave: 'total', nombre: 'Trámites' }]} /></Tarjeta>
        <Tarjeta titulo="Trámites por área"><GraficoBarras datos={datos.por_area.filter((a) => a.total > 0)} clave="nombre" horizontal alto={300} /></Tarjeta>
      </div>
    </div>
  );
}
