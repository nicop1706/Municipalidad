import { Alerta, Cargando, EncabezadoPagina, Paginador } from '../../componentes/basicos';
import { ResumenLista } from '../../componentes/ResumenLista';
import { usarDatos } from '../../componentes/usarDatos';
import { api } from '../../servicios/api';
import { Pagina, Tramite } from '../../tipos';
import { useState } from 'react';
import { TablaTramites } from './Tramites';

export default function Bandeja() {
  const [pagina, setPagina] = useState(1);
  const { datos, cargando, error } = usarDatos(() => api.get<Pagina<Tramite>>('/tramites/priorizados', { pagina, limite: 20 }), [pagina]);
  return (
    <div>
      <EncabezadoPagina titulo="Bandeja priorizada" descripcion="Trámites abiertos ordenados por prioridad, vencimiento y riesgo de retraso estimado. Es una recomendación de orden de trabajo: las recomendaciones algorítmicas no sustituyen las decisiones administrativas, y el personal puede cambiar la prioridad con una justificación." />
      <ResumenLista tipo="tramites" />
      {error && <Alerta>{error}</Alerta>}
      {cargando && !datos ? <Cargando /> : datos && <><TablaTramites filas={datos.datos} /><Paginador pagina={datos.pagina} limite={datos.limite} total={datos.total} alCambiar={setPagina} /></>}
    </div>
  );
}
