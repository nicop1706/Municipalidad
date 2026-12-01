import { Bot, Briefcase, Landmark, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usarDatos } from '../../componentes/usarDatos';
import { api } from '../../servicios/api';
import { Indicador } from '../../componentes/basicos';
import { numero } from '../../utilidades/formato';

interface Indicadores { tramites: { total: number; finalizados: number; en_tramite: number; promedio_dias_atencion: number; porcentaje_a_tiempo: number }; convocatorias_abiertas: number; aviso_datos_demostracion?: string }

export default function Inicio() {
  const { datos } = usarDatos(() => api.get<Indicadores>('/publico/indicadores'));
  const { datos: inst } = usarDatos(() => api.get<{ nombre: string; eslogan: string }>('/publico/institucional'));
  const tarjetas = [
    { a: '/seguimiento', icono: Search, t: 'Consulte su trámite', d: 'Con su código de seguimiento y su documento de identidad.' },
    { a: '/convocatorias-publicas', icono: Briefcase, t: 'Convocatorias de personal', d: 'Revise los puestos abiertos y sus requisitos.' },
    { a: '/transparencia', icono: Landmark, t: 'Transparencia', d: 'Indicadores agregados de atención, sin datos personales.' },
    { a: '/asistente', icono: Bot, t: 'Asistente virtual', d: 'Preguntas frecuentes sobre trámites y plazos.' },
  ];
  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[22px] bg-institucional-600 px-8 py-12 text-white"><svg aria-hidden="true" viewBox="0 0 400 200" className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-40"><path d="M0 160 C80 90 160 170 240 110 S360 60 400 30" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2" /><path d="M0 185 C90 130 170 195 250 140 S370 100 400 70" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="2" /><circle cx="330" cy="40" r="46" fill="#d4a91c" /></svg>
        <p className="text-sm uppercase tracking-wider text-oro-400">{inst?.nombre ?? 'Municipalidad'}</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold text-white">Gestión documental, trámites y selección de personal</h1>
        <p className="mt-3 max-w-2xl text-institucional-100">{inst?.eslogan ?? 'Atención más ordenada, transparente y trazable.'}</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link to="/ingresar" className="boton bg-oro-500 text-institucional-900 hover:bg-oro-400">Ingresar</Link><Link to="/registro" className="boton border border-white/60 text-white hover:bg-white/10">Crear cuenta ciudadana</Link></div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tarjetas.map((t) => <Link key={t.a} to={t.a} className="tarjeta transition-shadow hover:shadow-md"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f3ecd2] text-oro-600"><t.icono className="h-5 w-5" /></span><h2 className="mt-2">{t.t}</h2><p className="mt-1 text-sm text-gray-500">{t.d}</p></Link>)}
      </section>
      {datos && (
        <section aria-label="Indicadores públicos">
          <h2 className="mb-3">Indicadores de atención</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Indicador tono="oro" titulo="Trámites registrados" valor={numero(datos.tramites.total, 0)} />
            <Indicador tono="oscuro" titulo="Trámites finalizados" valor={numero(datos.tramites.finalizados, 0)} />
            <Indicador tono="oscuro" titulo="Tiempo medio de atención" valor={`${numero(datos.tramites.promedio_dias_atencion)} días`} />
            <Indicador titulo="Convocatorias abiertas" valor={datos.convocatorias_abiertas} />
          </div>
        </section>
      )}
    </div>
  );
}
