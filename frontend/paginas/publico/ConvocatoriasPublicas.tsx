import { Link } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, EstadoVacio, Tarjeta } from '../../componentes/basicos';
import { usarDatos } from '../../componentes/usarDatos';
import { api } from '../../servicios/api';
import { fechaCorta, humanizar } from '../../utilidades/formato';

interface Conv { id: number; codigo: string; puesto: string; descripcion: string; formacion_requerida: string; anios_experiencia_minimos: number; vacantes: number; fecha_inicio: string; fecha_cierre: string; area: string; requisitos: { tipo: string; descripcion: string; obligatorio: number }[] }

export default function ConvocatoriasPublicas({ enPortal = false }: { enPortal?: boolean }) {
  const { datos, cargando, error } = usarDatos(() => api.get<Conv[]>('/publico/convocatorias'));
  if (cargando) return <Cargando />;
  if (error) return <Alerta>{error}</Alerta>;
  return (
    <div>
      <EncabezadoPagina titulo="Convocatorias abiertas" descripcion="La evaluación inicial de currículos compara el contenido del documento con los requisitos del puesto. El porcentaje resultante indica coincidencia con los requisitos; no es una probabilidad de contratación y la decisión final siempre es de una persona." />
      {!datos?.length ? <EstadoVacio titulo="No hay convocatorias abiertas por ahora" /> : (
        <div className="space-y-4">
          {datos.map((c) => (
            <Tarjeta key={c.id} titulo={`${c.puesto} (${c.codigo})`} acciones={<span className="text-xs text-gray-500">Cierra el {fechaCorta(c.fecha_cierre)}</span>}>
              <p className="text-sm text-gray-600">{c.descripcion}</p>
              <p className="mt-2 text-sm"><b>Área:</b> {c.area ?? '—'} · <b>Vacantes:</b> {c.vacantes} · <b>Experiencia mínima:</b> {c.anios_experiencia_minimos} año(s) · <b>Formación:</b> {c.formacion_requerida ?? '—'}</p>
              <ul className="mt-2 list-inside list-disc text-sm text-gray-700">{c.requisitos.map((r, i) => <li key={i}>{humanizar(r.tipo)}: {r.descripcion} {r.obligatorio ? <span className="text-xs text-red-700">(obligatorio)</span> : null}</li>)}</ul>
              <div className="mt-3"><Link to={enPortal ? '/postulante/convocatorias' : '/registro?tipo=postulante'} className="boton-primario">{enPortal ? 'Postular' : 'Crear cuenta para postular'}</Link></div>
            </Tarjeta>
          ))}
        </div>
      )}
    </div>
  );
}
