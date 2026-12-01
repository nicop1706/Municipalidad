import { FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alerta, EncabezadoPagina, InsigniaEstado, Tarjeta } from '../../componentes/basicos';
import { Entrada } from '../../componentes/formularios';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, fechaHora } from '../../utilidades/formato';

interface Seguimiento { codigo: string; asunto: string; estado: string; estado_etiqueta: string; fecha_registro: string; fecha_limite: string; fecha_finalizacion: string | null; categoria: string; area: string; historial: { fecha: string; accion: string; estado_nuevo: string; detalle: string }[] }

export default function SeguimientoPublico() {
  const [params] = useSearchParams();
  const [codigo, setCodigo] = useState(params.get('codigo') ?? '');
  const [documento, setDocumento] = useState('');
  const [resultado, setResultado] = useState<Seguimiento | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [consultando, setConsultando] = useState(false);

  const consultar = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setResultado(null); setConsultando(true);
    try { setResultado(await api.get<Seguimiento>(`/publico/seguimiento/${encodeURIComponent(codigo.trim().toUpperCase())}`, { documento: documento.trim() })); }
    catch (err) { setError(mensajeDeError(err)); }
    finally { setConsultando(false); }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina titulo="Seguimiento de trámite" descripcion="Ingrese el código de seguimiento de 12 caracteres que recibió al presentar su trámite y el número de su documento de identidad." />
      <form onSubmit={consultar} className="tarjeta grid gap-3 sm:grid-cols-2">
        <Entrada etiqueta="Código de seguimiento" value={codigo} onChange={(e) => setCodigo(e.target.value)} maxLength={12} required autoComplete="off" />
        <Entrada etiqueta="Documento de identidad" value={documento} onChange={(e) => setDocumento(e.target.value)} maxLength={15} required autoComplete="off" />
        <div className="sm:col-span-2"><button className="boton-primario" disabled={consultando}>{consultando ? 'Consultando…' : 'Consultar'}</button></div>
      </form>
      {error && <div className="mt-4"><Alerta>{error}</Alerta></div>}
      {resultado && (
        <Tarjeta className="mt-4" titulo={`${resultado.codigo} · ${resultado.categoria}`} acciones={<InsigniaEstado estado={resultado.estado} />}>
          <p className="text-sm">{resultado.asunto}</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm"><div><dt className="text-gray-500">Área</dt><dd>{resultado.area}</dd></div><div><dt className="text-gray-500">Registrado</dt><dd>{fechaCorta(resultado.fecha_registro)}</dd></div><div><dt className="text-gray-500">Fecha límite</dt><dd>{fechaCorta(resultado.fecha_limite)}</dd></div><div><dt className="text-gray-500">Finalización</dt><dd>{fechaCorta(resultado.fecha_finalizacion)}</dd></div></dl>
          <h3 className="mb-2 mt-4 text-sm font-semibold">Historial</h3>
          <ol className="space-y-3 border-l-2 border-institucional-200 pl-4">{resultado.historial.map((h, i) => <li key={i}><p className="text-sm font-medium">{h.detalle || h.accion}</p><p className="text-xs text-gray-500">{fechaHora(h.fecha)}</p></li>)}</ol>
        </Tarjeta>
      )}
    </div>
  );
}
