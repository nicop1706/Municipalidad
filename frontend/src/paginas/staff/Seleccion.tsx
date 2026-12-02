import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, Indicador, InsigniaEstado, Modal, Tabla, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, Entrada, Selector } from '../../componentes/formularios';
import { GraficoBarras } from '../../componentes/graficos';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaCorta, fechaHora, humanizar } from '../../utilidades/formato';

const AVISO = 'El porcentaje indica coincidencia con los requisitos del puesto. No es una probabilidad de contratación ni reemplaza la evaluación de una persona.';

export default function Seleccion() {
  const { datos, cargando, error } = usarDatos(() => api.get<any>('/seleccion/panel'));
  if (cargando) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'Sin datos'}</Alerta>;
  const i = datos.indicadores;
  return (
    <div>
      <EncabezadoPagina titulo="Panel de selección de personal" descripcion={AVISO} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador tono="oro" titulo="Convocatorias abiertas" valor={i.abiertas} /><Indicador tono="oscuro" titulo="Convocatorias cerradas" valor={i.cerradas} /><Indicador titulo="Postulantes" valor={i.postulantes} /><Indicador titulo="Currículos" valor={i.curriculos} />
        <Indicador titulo="Evaluados" valor={i.evaluados} /><Indicador titulo="En evaluación" valor={i.en_evaluacion} /><Indicador titulo="Preseleccionados" valor={i.preseleccionados} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Postulantes por convocatoria"><GraficoBarras datos={datos.por_convocatoria} clave="codigo" valor="postulantes" /></Tarjeta>
        <Tarjeta titulo="Detalle por convocatoria"><Tabla vacio={!datos.por_convocatoria.length}><thead><tr><th>Convocatoria</th><th>Postulantes</th><th>Preselecc.</th><th>Coinc. prom.</th></tr></thead><tbody>{datos.por_convocatoria.map((c: any) => <tr key={c.codigo}><td>{c.puesto}<span className="block text-xs text-gray-500">{c.codigo}</span></td><td>{c.postulantes}</td><td>{c.preseleccionados}</td><td>{c.coincidencia_promedio === null ? '—' : `${Number(c.coincidencia_promedio).toFixed(0)}%`}</td></tr>)}</tbody></Tabla></Tarjeta>
      </div>
    </div>
  );
}

const colorPct = (p: number) => (p >= 75 ? 'bg-green-500' : p >= 50 ? 'bg-amber-500' : 'bg-red-400');
function BarraCoincidencia({ valor }: { valor: number }) {
  return <div className="flex items-center gap-2" aria-label={`Coincidencia ${valor.toFixed(0)}%`}><div className="h-2 w-24 rounded bg-gray-200"><div className={`h-2 rounded ${colorPct(valor)}`} style={{ width: `${Math.min(100, valor)}%` }} /></div><span className="text-sm font-medium">{valor.toFixed(0)}%</span></div>;
}

export function ResultadosConvocatoria() {
  const { id } = useParams();
  const { datos, cargando, error } = usarDatos(() => api.get<any>(`/seleccion/convocatorias/${id}/resultados`), [id]);
  const { datos: sim } = usarDatos(() => api.get<any>(`/seleccion/convocatorias/${id}/similitud`).catch(() => null), [id]);
  if (cargando && !datos) return <Cargando />;
  if (error || !datos) return <Alerta>{error ?? 'Sin datos'}</Alerta>;
  return (
    <div>
      <EncabezadoPagina titulo={`Resultados: ${datos.convocatoria.puesto}`} hero descripcion={datos.aviso ?? AVISO} acciones={<Link to={`/app/convocatorias/${id}`} className="boton-secundario">Ver convocatoria</Link>} />
      <Alerta tipo="info">Orden referencial por coincidencia con los requisitos. La preselección y la selección requieren siempre una evaluación humana registrada.</Alerta>
      <div className="mt-3"><Tabla vacio={!datos.datos.length}><thead><tr><th>Postulante</th><th>Coincidencia</th><th>Similitud TF-IDF</th><th>Experiencia</th><th>Pendientes</th><th>Estado</th><th /></tr></thead>
        <tbody>{datos.datos.map((r: any) => <tr key={r.postulacion_id}>
          <td>{r.postulante}{r.usado_ocr ? <span className="ml-1 rounded bg-purple-100 px-1 text-[11px] text-purple-800">OCR</span> : null}{r.estado_procesamiento !== 'procesado' && <span className="block text-xs text-orange-700">Procesamiento: {humanizar(r.estado_procesamiento)}</span>}</td>
          <td>{r.porcentaje_coincidencia === null ? <span className="text-xs text-gray-500">Sin analizar</span> : <BarraCoincidencia valor={Number(r.porcentaje_coincidencia)} />}</td>
          <td>{r.similitud_tfidf === null ? '—' : Number(r.similitud_tfidf).toFixed(2)}</td><td>{r.anios_experiencia_detectados ?? '—'} año(s)</td>
          <td className="text-xs">{r.requisitos_pendientes?.length ? `${r.requisitos_pendientes.length} requisito(s)` : 'Ninguno'}</td><td><InsigniaEstado estado={r.estado} /></td>
          <td><Link className="boton-enlace" to={`/app/seleccion/postulaciones/${r.postulacion_id}`}>Evaluar</Link></td></tr>)}</tbody></Tabla></div>
      {sim?.pares?.length > 0 && <Tarjeta className="mt-4" titulo="Currículos muy similares entre sí"><p className="mb-2 text-xs text-gray-500">{sim.nota}</p><ul className="text-sm">{sim.pares.map((p: any, i: number) => <li key={i}>{p.a.nombre} ↔ {p.b.nombre}: {(p.similitud * 100).toFixed(0)}%</li>)}</ul></Tarjeta>}
    </div>
  );
}

export function PostulacionDetalle() {
  const { id } = useParams();
  const { puede } = useAutenticacion();
  const { datos: p, cargando, error, recargar } = usarDatos(() => api.get<any>(`/seleccion/postulaciones/${id}`), [id]);
  const [modal, setModal] = useState<null | 'evaluacion' | 'entrevista' | 'estado'>(null);
  const [f, setF] = useState<any>({});
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  if (cargando && !p) return <Cargando />;
  if (error || !p) return <Alerta>{error ?? 'No encontrada'}</Alerta>;
  const r = p.resultado;
  const abrir = (m: typeof modal, ini: any = {}) => { setF(ini); setErrorForm(null); setModal(m); };
  const campo = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErrorForm(null);
    try {
      if (modal === 'evaluacion') await api.post(`/seleccion/postulaciones/${id}/evaluaciones`, { puntaje: f.puntaje === '' || f.puntaje === undefined ? null : Number(f.puntaje), recomendacion: f.recomendacion, observaciones: f.observaciones });
      if (modal === 'entrevista') await api.post(`/seleccion/postulaciones/${id}/entrevistas`, { fecha_hora: f.fecha_hora, lugar: f.lugar || null });
      if (modal === 'estado') await api.put(`/seleccion/postulaciones/${id}/estado`, { estado: f.estado, observacion: f.observacion || null });
      setModal(null); setMsg({ t: 'exito', m: 'Registrado correctamente' }); recargar();
    } catch (err) { setErrorForm(mensajeDeError(err)); }
  };
  const reanalizar = async () => { setMsg(null); try { await api.post(`/seleccion/postulaciones/${id}/analizar`); setMsg({ t: 'exito', m: 'Análisis actualizado' }); recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };
  const resultadoEntrevista = async (eid: number, resultado: string) => { try { await api.put(`/seleccion/entrevistas/${eid}/resultado`, { resultado }); recargar(); } catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); } };

  return (
    <div>
      <EncabezadoPagina titulo={`${p.apellidos}, ${p.nombres}`} hero descripcion={`${p.codigo} · ${p.puesto}`} acciones={<>
        <InsigniaEstado estado={p.estado} />
        {puede('seleccion.evaluar') && <button className="boton-secundario" onClick={reanalizar}>Reanalizar</button>}
        {puede('seleccion.evaluar') && <button className="boton-secundario" onClick={() => abrir('evaluacion', { recomendacion: 'pendiente' })}>Registrar evaluación</button>}
        {puede('seleccion.decidir') && <button className="boton-secundario" onClick={() => abrir('entrevista')}>Programar entrevista</button>}
        {puede('seleccion.decidir') && p.transiciones_permitidas.length > 0 && <button className="boton-primario" onClick={() => abrir('estado')}>Cambiar estado</button>}</>} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      <Alerta tipo="info">{AVISO}</Alerta>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Evaluación automática de apoyo">
          {!r ? <p className="text-sm text-gray-500">Este currículo aún no ha sido analizado.</p> : <div className="space-y-3 text-sm">
            <div className="flex items-center gap-4"><div><p className="text-gray-500">Coincidencia con requisitos</p><BarraCoincidencia valor={Number(r.porcentaje_coincidencia)} /></div><div><p className="text-gray-500">Similitud TF-IDF</p><p className="font-medium">{Number(r.similitud_tfidf).toFixed(2)}</p></div><div><p className="text-gray-500">Perfil</p><p className="font-medium">{humanizar(r.perfil_clasificado)}</p></div></div>
            <p className="rounded bg-superficie p-3">{r.justificacion}</p>
            <div><p className="mb-1 font-medium">Requisitos cumplidos</p><ul className="list-inside list-disc">{r.requisitos_cumplidos.map((x: any, i: number) => <li key={i}>{x.descripcion}{x.evidencia && <span className="block text-xs text-gray-500">Evidencia: {x.evidencia}</span>}</li>)}</ul></div>
            {r.requisitos_pendientes.length > 0 && <div><p className="mb-1 font-medium text-orange-800">Requisitos pendientes</p><ul className="list-inside list-disc">{r.requisitos_pendientes.map((x: any, i: number) => <li key={i}>{x.descripcion}{x.obligatorio ? <span className="text-xs text-red-700"> (obligatorio)</span> : null}</li>)}</ul></div>}
            <p className="text-xs text-gray-400">Método {r.version_metodo} · {fechaHora(r.creado_en)}</p></div>}
        </Tarjeta>
        <Tarjeta titulo="Datos extraídos del currículo">
          {p.curriculo?.datos_extraidos ? <div className="space-y-2 text-sm">
            <p><b>Formación:</b> {p.curriculo.datos_extraidos.formacion?.join('; ') || '—'} ({humanizar(p.curriculo.datos_extraidos.nivel_formacion)})</p>
            <p><b>Experiencia detectada:</b> {p.curriculo.datos_extraidos.anios_experiencia} año(s)</p>
            <p><b>Habilidades:</b> {p.curriculo.datos_extraidos.habilidades?.join(', ') || '—'}</p>
            <p><b>Certificaciones:</b> {p.curriculo.datos_extraidos.certificaciones?.join(', ') || '—'}</p><p><b>Idiomas:</b> {p.curriculo.datos_extraidos.idiomas?.join(', ') || '—'}</p>
            <p className="text-xs text-gray-500">{p.curriculo.usado_ocr ? 'Texto obtenido con OCR; revise el original. ' : ''}Estado: {humanizar(p.curriculo.estado_procesamiento)}</p>
            {p.curriculo_id && <button className="boton-enlace" onClick={() => api.abrir(`/postulantes/curriculos/${p.curriculo_id}/archivo`).catch((e) => setMsg({ t: 'error', m: mensajeDeError(e) }))}>Ver currículo original</button>}</div> : <p className="text-sm text-gray-500">Sin datos extraídos.</p>}
        </Tarjeta>
        <Tarjeta titulo="Evaluaciones humanas">{!p.evaluaciones.length ? <p className="text-sm text-gray-500">Sin evaluaciones registradas. Se requiere al menos una antes de preseleccionar o seleccionar.</p> : <ul className="space-y-2 text-sm">{p.evaluaciones.map((e: any) => <li key={e.id} className="rounded border border-gray-100 p-2"><b>{humanizar(e.recomendacion)}</b>{e.puntaje !== null && ` · ${e.puntaje}/100`}<p>{e.observaciones}</p><p className="text-xs text-gray-500">{e.evaluador} · {fechaHora(e.creado_en)}</p></li>)}</ul>}</Tarjeta>
        <Tarjeta titulo="Entrevistas">{!p.entrevistas.length ? <p className="text-sm text-gray-500">Sin entrevistas programadas.</p> : <ul className="space-y-2 text-sm">{p.entrevistas.map((e: any) => <li key={e.id} className="rounded border border-gray-100 p-2">{fechaHora(e.fecha_hora)} · {e.lugar ?? 'Lugar por definir'} · <b>{humanizar(e.resultado)}</b>{puede('seleccion.decidir') && e.resultado === 'pendiente' && <span className="ml-2"><button className="boton-enlace mr-2" onClick={() => resultadoEntrevista(e.id, 'favorable')}>Favorable</button><button className="boton-enlace" onClick={() => resultadoEntrevista(e.id, 'desfavorable')}>Desfavorable</button></span>}</li>)}</ul>}</Tarjeta>
      </div>
      <Tarjeta className="mt-4" titulo="Historial de la postulación"><ol className="space-y-2 border-l-2 border-institucional-200 pl-4 text-sm">{p.historial.map((h: any, i: number) => <li key={i}><b>{humanizar(h.estado_nuevo)}</b> {h.observacion ? `— ${h.observacion}` : ''}<span className="block text-xs text-gray-500">{fechaHora(h.fecha)} · {h.usuario ?? 'Sistema'}</span></li>)}</ol></Tarjeta>

      <Modal abierto={modal === 'evaluacion'} titulo="Registrar evaluación humana" alCerrar={() => setModal(null)}>
        <form onSubmit={enviar} className="space-y-3">{errorForm && <Alerta>{errorForm}</Alerta>}
          <Selector etiqueta="Recomendación" value={f.recomendacion ?? ''} onChange={campo('recomendacion')} opciones={[{ valor: 'avanza', texto: 'Avanza' }, { valor: 'no_avanza', texto: 'No avanza' }, { valor: 'pendiente', texto: 'Pendiente' }]} />
          <Entrada etiqueta="Puntaje (0 a 100, opcional)" type="number" min={0} max={100} value={f.puntaje ?? ''} onChange={campo('puntaje')} />
          <AreaTexto etiqueta="Observaciones (criterios técnicos del puesto)" value={f.observaciones ?? ''} onChange={campo('observaciones')} required minLength={5} />
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(null)}>Cancelar</button><button className="boton-primario">Guardar</button></div></form>
      </Modal>
      <Modal abierto={modal === 'entrevista'} titulo="Programar entrevista" alCerrar={() => setModal(null)}>
        <form onSubmit={enviar} className="space-y-3">{errorForm && <Alerta>{errorForm}</Alerta>}
          <Entrada etiqueta="Fecha y hora" type="datetime-local" value={f.fecha_hora ?? ''} onChange={campo('fecha_hora')} required /><Entrada etiqueta="Lugar o enlace" value={f.lugar ?? ''} onChange={campo('lugar')} />
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(null)}>Cancelar</button><button className="boton-primario">Programar</button></div></form>
      </Modal>
      <Modal abierto={modal === 'estado'} titulo="Cambiar estado de la postulación" alCerrar={() => setModal(null)}>
        <form onSubmit={enviar} className="space-y-3">{errorForm && <Alerta>{errorForm}</Alerta>}
          <Selector etiqueta="Nuevo estado" value={f.estado ?? ''} onChange={campo('estado')} required vacio="Seleccione…" opciones={p.transiciones_permitidas.map((t: any) => ({ valor: t.valor, texto: t.etiqueta }))} />
          <AreaTexto etiqueta="Observación" value={f.observacion ?? ''} onChange={campo('observacion')} />
          <p className="text-xs text-gray-500">La decisión es de la persona responsable; el sistema exige una evaluación humana previa para preseleccionar o seleccionar.</p>
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setModal(null)}>Cancelar</button><button className="boton-primario">Confirmar</button></div></form>
      </Modal>
    </div>
  );
}
export { fechaCorta };
