import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { Alerta, Cargando, EncabezadoPagina, EstadoVacio, Tabla, Tarjeta } from '../../componentes/basicos';
import { Entrada, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { api, mensajeDeError } from '../../servicios/api';
import { Area } from '../../tipos';

export default function Reportes() {
  const { datos: catalogo, cargando } = usarDatos(() => api.get<{ clave: string; titulo: string }[]>('/reportes'));
  const { datos: areas } = usarDatos(() => api.get<Area[]>('/areas').catch(() => [] as Area[]));
  const [clave, setClave] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [area, setArea] = useState('');
  const [vista, setVista] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const filtros = { desde, hasta, area_id: area };
  const previsualizar = async () => { setError(null); setTrabajando(true); try { setVista(await api.get('/reportes/' + clave, filtros)); } catch (e) { setError(mensajeDeError(e)); } finally { setTrabajando(false); } };
  const exportar = async (formato: 'pdf' | 'xlsx') => { setError(null); try { await api.descargar(`/reportes/${clave}`, `reporte-${clave}.${formato}`, { ...filtros, formato }); } catch (e) { setError(mensajeDeError(e)); } };
  if (cargando) return <Cargando />;
  if (!catalogo?.length) return <EstadoVacio titulo="Su rol no tiene reportes disponibles" />;
  return (
    <div>
      <EncabezadoPagina titulo="Reportes" descripcion="Exportación a PDF y Excel con los datos reales del sistema. Los números de documento aparecen enmascarados y cada exportación queda registrada en la auditoría." />
      <Tarjeta>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Selector etiqueta="Reporte" value={clave} onChange={(e) => { setClave(e.target.value); setVista(null); }} vacio="Seleccione…" opciones={catalogo.map((c) => ({ valor: c.clave, texto: c.titulo }))} />
          <Entrada etiqueta="Desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /><Entrada etiqueta="Hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          <Selector etiqueta="Área" value={area} onChange={(e) => setArea(e.target.value)} vacio="Todas" opciones={(areas ?? []).map((a) => ({ valor: a.id, texto: a.nombre }))} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2"><button className="boton-primario" disabled={!clave || trabajando} onClick={previsualizar}>Vista previa</button><button className="boton-secundario" disabled={!clave} onClick={() => exportar('pdf')}><FileText className="h-4 w-4" />Exportar PDF</button><button className="boton-secundario" disabled={!clave} onClick={() => exportar('xlsx')}><FileSpreadsheet className="h-4 w-4" />Exportar Excel</button></div>
      </Tarjeta>
      {error && <div className="mt-3"><Alerta>{error}</Alerta></div>}
      {vista && <div className="mt-4"><p className="mb-2 text-sm text-gray-600">{vista.titulo} — {vista.total} registro(s){vista.total > vista.datos.length ? ` (vista previa de ${vista.datos.length})` : ''}</p>
        <Tabla vacio={!vista.datos.length}><thead><tr>{vista.columnas.map((c: any) => <th key={c.clave ?? c}>{c.titulo ?? c.etiqueta ?? c}</th>)}</tr></thead><tbody>{vista.datos.map((f: any, i: number) => <tr key={i}>{vista.columnas.map((c: any) => <td key={c.clave ?? c}>{String(f[c.clave ?? c] ?? '')}</td>)}</tr>)}</tbody></Tabla></div>}
    </div>
  );
}
