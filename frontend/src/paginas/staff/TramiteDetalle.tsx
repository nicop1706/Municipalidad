import { Building2, CalendarClock, CalendarDays, ChevronDown, Download, Eye, FileText, Gauge, Mail, Phone, RefreshCw, Upload, UserRound } from 'lucide-react';
import { FormEvent, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta, Avatar, Cargando, DatoIcono, InsigniaEstado, InsigniaPrioridad, LineaAvance, Medidor, Modal, Tabla, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { Area } from '../../tipos';
import { ETIQUETAS_PRIORIDAD, TIPOS_DOCUMENTO, fechaCorta, fechaHora, humanizar, numero, porcentaje, tamano } from '../../utilidades/formato';
import { OPCIONES_PRIORIDAD } from './Tramites';

type Accion = 'estado' | 'asignar' | 'derivar' | 'prioridad' | 'anular' | null;

export default function TramiteDetalle() {
  const { id } = useParams();
  const { puede } = useAutenticacion();
  const { datos: t, cargando, error, recargar } = usarDatos(() => api.get<any>(`/tramites/${id}`), [id]);
  const { datos: areas } = usarDatos(() => api.get<Area[]>('/areas').catch(() => [] as Area[]));
  const { datos: trabajadores } = usarDatos(() => api.get<any[]>('/areas/trabajadores').catch(() => [] as any[]));
  const [accion, setAccion] = useState<Accion>(null);
  const [menu, setMenu] = useState(false);
  const [valor, setValor] = useState('');
  const [texto, setTexto] = useState('');
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const entradaArchivo = useRef<HTMLInputElement>(null);

  if (cargando && !t) return <Cargando />;
  if (error || !t) return <Alerta>{error ?? 'Trámite no encontrado'}</Alerta>;

  const abrirAccion = (a: Accion) => { setAccion(a); setValor(''); setTexto(''); setErrorAccion(null); };
  const ejecutar = async (e: FormEvent) => {
    e.preventDefault(); setErrorAccion(null);
    try {
      if (accion === 'estado') await api.post(`/tramites/${id}/estado`, { estado: valor, observacion: texto || null });
      if (accion === 'asignar') await api.post(`/tramites/${id}/asignar`, { trabajador_id: Number(valor), motivo: texto || undefined });
      if (accion === 'derivar') await api.post(`/tramites/${id}/derivar`, { area_id: Number(valor), motivo: texto });
      if (accion === 'prioridad') await api.put(`/tramites/${id}/prioridad`, { prioridad: valor, justificacion: texto });
      if (accion === 'anular') await api.post(`/tramites/${id}/anular`, { motivo: texto });
      setAviso('Acción registrada correctamente'); setAccion(null); recargar();
    } catch (err) { setErrorAccion(mensajeDeError(err)); }
  };
  const predecir = async () => {
    setAviso(null);
    try { await api.post('/predicciones/ejecutar', { tramite_ids: [Number(id)] }); setAviso('Predicción actualizada'); recargar(); }
    catch (err) { setAviso(null); setErrorAccion(mensajeDeError(err)); }
  };
  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    setSubiendo(true); setErrorAccion(null);
    try { const f = new FormData(); f.append('archivo', archivo); f.append('tramite_id', String(id)); await api.subir('/documentos', f); setAviso('Documento cargado'); recargar(); }
    catch (err) { setErrorAccion(mensajeDeError(err)); }
    finally { setSubiendo(false); if (entradaArchivo.current) entradaArchivo.current.value = ''; }
  };

  const p = t.prediccion;
  const abierto = !['finalizado'].includes(t.estado) && !t.anulado;
  const trabajadoresArea = (trabajadores ?? []).filter((w: any) => w.area_id === t.area_id && w.activo);
  const titulos: Record<string, string> = { estado: 'Cambiar estado', asignar: 'Reasignar responsable', derivar: 'Derivar a otra área', prioridad: 'Cambiar prioridad manualmente', anular: 'Anular trámite' };

  const vencido = abierto && t.dias_restantes < 0;
  const pasos = [{ id: 'registrado', titulo: 'Registrado' }, { id: 'pendiente_revision', titulo: 'En revisión' }, { id: 'en_evaluacion', titulo: 'En evaluación' }, { id: 'finalizado', titulo: 'Finalizado' }];
  const actual = t.estado === 'aprobado' ? 'en_evaluacion' : t.estado;
  const hayMas = abierto && (puede('tramites.asignar') || puede('tramites.priorizar'));

  return (
    <div>
      <section aria-label="Resumen del trámite" className="relative overflow-hidden rounded-[22px] bg-institucional-600 px-7 py-6 text-white">
        <svg aria-hidden="true" viewBox="0 0 300 150" className="pointer-events-none absolute right-0 top-0 h-full w-72 opacity-50"><path d="M0 120 C60 60 120 130 180 80 S260 40 300 20" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" /><path d="M0 140 C60 90 130 150 190 108 S260 80 300 52" fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="1.6" /></svg>
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-light opacity-85">Código de seguimiento · <span className="font-medium">{t.codigo_seguimiento}</span></p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">{t.codigo}{t.anulado ? ' (anulado)' : ''}</h1>
            <p className="mt-1 opacity-90">{t.asunto}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <InsigniaEstado estado={t.estado} /><InsigniaPrioridad prioridad={t.prioridad} />{t.prioridad_manual ? <span className="rounded-full bg-white/15 px-3 py-1 text-xs">prioridad manual</span> : null}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-light opacity-85">Plazo</p>
            <p className={`text-4xl font-semibold leading-tight ${vencido ? 'text-[#ff9d8f]' : 'text-oro-400'}`}>{t.estado === 'finalizado' ? 'Cerrado' : vencido ? `−${-t.dias_restantes} días` : `${t.dias_restantes} días`}</p>
            <p className="text-xs opacity-85">{t.estado === 'finalizado' ? 'trámite finalizado' : vencido ? `vencido el ${fechaCorta(t.fecha_limite)}` : `vence el ${fechaCorta(t.fecha_limite)}`}</p>
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap items-center gap-2">
          {abierto && puede('tramites.editar') && t.transiciones_permitidas.length > 0 && <button className="boton-primario" onClick={() => abrirAccion('estado')}>Cambiar estado</button>}
          {hayMas && (
            <div className="relative">
              <button className="boton border border-white/30 bg-white/10 text-white hover:bg-white/20" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>Más acciones<ChevronDown className="h-4 w-4" /></button>
              {menu && (
                <div role="menu" className="absolute left-0 z-20 mt-1 w-52 rounded-2xl bg-white py-1 text-institucional-800 shadow-xl">
                  {puede('tramites.asignar') && <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm hover:bg-institucional-50" onClick={() => { setMenu(false); abrirAccion('asignar'); }}>Reasignar responsable</button>}
                  {puede('tramites.asignar') && <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm hover:bg-institucional-50" onClick={() => { setMenu(false); abrirAccion('derivar'); }}>Derivar a otra área</button>}
                  {puede('tramites.priorizar') && <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm hover:bg-institucional-50" onClick={() => { setMenu(false); abrirAccion('prioridad'); }}>Cambiar prioridad</button>}
                </div>
              )}
            </div>
          )}
          {abierto && puede('tramites.anular') && <button className="boton border border-[#f0b4ac] bg-transparent text-[#ffb4a8] hover:bg-white/10" onClick={() => abrirAccion('anular')}>Anular</button>}
        </div>
      </section>
      {aviso && <div className="mt-4"><Alerta tipo="exito" alCerrar={() => setAviso(null)}>{aviso}</Alerta></div>}
      {errorAccion && !accion && <div className="mt-4"><Alerta alCerrar={() => setErrorAccion(null)}>{errorAccion}</Alerta></div>}

      <Tarjeta className="mt-4"><LineaAvance pasos={pasos} actual={actual} excepcion={['observado', 'pendiente_subsanacion', 'rechazado'].includes(t.estado) ? `Estado actual: ${humanizar(t.estado)}` : undefined} /></Tarjeta>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.9fr_1fr]">
        <Tarjeta titulo="Datos del trámite">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            <DatoIcono icono={FileText} titulo="Categoría">{t.categoria}</DatoIcono>
            <DatoIcono icono={Building2} titulo="Área">{t.area}</DatoIcono>
            <DatoIcono icono={UserRound} titulo="Responsable">{t.responsable ?? 'Sin asignar'}</DatoIcono>
            <DatoIcono icono={CalendarDays} titulo="Registrado">{fechaCorta(t.fecha_registro)}</DatoIcono>
            <DatoIcono icono={CalendarClock} titulo="Fecha límite">{fechaCorta(t.fecha_limite)}{vencido && <span className="block text-xs font-medium text-red-600">{-t.dias_restantes} días de retraso</span>}</DatoIcono>
            <DatoIcono icono={Gauge} titulo="Complejidad">{t.complejidad} de 5</DatoIcono>
          </dl>
          {t.descripcion && <p className="mt-5 whitespace-pre-wrap rounded-2xl bg-superficie p-4 text-sm">{t.descripcion}</p>}
          {t.justificacion_prioridad && <p className="mt-3 text-sm"><b>Justificación de prioridad manual:</b> {t.justificacion_prioridad}</p>}
          {t.motivo_anulacion && <p className="mt-3 text-sm text-red-700"><b>Motivo de anulación:</b> {t.motivo_anulacion}</p>}
          {t.satisfaccion && <p className="mt-3 text-sm"><b>Satisfacción del ciudadano:</b> {t.satisfaccion.puntaje}/5 {t.satisfaccion.comentario ? `— ${t.satisfaccion.comentario}` : ''}</p>}
        </Tarjeta>
        <Tarjeta titulo="Ciudadano">
          <div className="flex items-center gap-3"><Avatar nombre={t.ciudadano} tam={54} /><div><p className="text-base font-semibold">{t.ciudadano}</p><p className="text-xs text-gray-500">{t.tipo_documento} {t.numero_documento}</p></div></div>
          <div className="mt-5 space-y-3 text-sm">
            <p className="flex items-center gap-2.5"><Mail className="h-4 w-4 shrink-0 text-oro-600" />{t.ciudadano_correo ? <a className="break-all hover:underline" href={`mailto:${t.ciudadano_correo}`}>{t.ciudadano_correo}</a> : 'Sin correo'}</p>
            <p className="flex items-center gap-2.5"><Phone className="h-4 w-4 shrink-0 text-oro-600" />{t.ciudadano_telefono ? <a className="hover:underline" href={`tel:${t.ciudadano_telefono}`}>{t.ciudadano_telefono}</a> : 'Sin teléfono'}</p>
          </div>
          <Link to={`/app/ciudadanos/${t.ciudadano_id}`} className="boton-secundario mt-5 w-full">Ver ficha del ciudadano</Link>
        </Tarjeta>
      </div>

      <Tarjeta className="mt-4" titulo="Apoyo analítico" acciones={puede('predicciones.ejecutar') && abierto ? <button className="boton-secundario" onClick={predecir}><RefreshCw className="h-4 w-4" />Calcular predicción</button> : undefined}>
        {!p ? <p className="text-sm text-gray-500">Aún no hay predicción para este trámite.</p> : (
          <div className="space-y-4 text-sm">
            <div className="grid items-center gap-5 sm:grid-cols-[1.2fr_1fr_1fr]">
              <div className="flex items-center gap-4"><Medidor valor={Number(p.riesgo_retraso) || 0} etiqueta="Riesgo de retraso" /><div><p className="text-xs text-gray-500">Riesgo de retraso</p></div></div>
              <div><p className="text-xs text-gray-500">Tiempo estimado</p><p className="text-2xl font-semibold">{numero(p.dias_estimados)} días</p><p className="mt-1 text-xs text-gray-500">Calculada {fechaHora(p.creado_en)}</p></div>
              <div><p className="text-xs text-gray-500">Prioridad sugerida</p><p className="pt-1.5">{p.prioridad_sugerida ? <InsigniaPrioridad prioridad={p.prioridad_sugerida} /> : '—'}</p></div>
            </div>
            {p.explicacion?.factores_principales?.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-gray-500">Factores principales:</span>{p.explicacion.factores_principales.map((f: any) => <span key={f.factor} className="rounded-full bg-institucional-50 px-3 py-1 text-xs">{f.factor}</span>)}</div>}
            {p.es_anomalia ? <Alerta tipo="aviso"><b>Posible anomalía:</b> {(p.motivos_anomalia ?? []).join(' · ')}</Alerta> : null}
            <p className="text-xs text-gray-500">{p.explicacion?.nota ?? 'Sugerencia automática de apoyo. La decisión final la toma el personal autorizado.'}</p>
          </div>
        )}
      </Tarjeta>

      <Tarjeta className="mt-4" titulo={`Documentos (${t.documentos.length})`} acciones={puede('documentos.subir') && abierto ? <><input ref={entradaArchivo} type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={subir} aria-label="Seleccionar archivo" /><button className="boton-secundario" disabled={subiendo} onClick={() => entradaArchivo.current?.click()}><Upload className="h-4 w-4" />{subiendo ? 'Cargando…' : 'Subir documento'}</button></> : undefined}>
        <Tabla vacio={!t.documentos.length}>
          <thead><tr><th>Archivo</th><th>Tipo</th><th>Versión</th><th>Tamaño</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>{t.documentos.map((d: any) => (
            <tr key={d.id}><td><Link className="boton-enlace" to={`/app/documentos/${d.id}`}>{d.nombre_original}</Link></td><td>{humanizar(d.tipo_documento)}{d.clasificacion_automatica ? <span className="block text-xs text-gray-500">Sugerido: {humanizar(d.clasificacion_automatica)}</span> : null}</td><td>v{d.version}</td><td>{tamano(d.tamano_bytes)}</td><td>{d.observado ? <span className="text-orange-700">Observado: {d.observacion}</span> : 'Conforme'}</td>
              <td className="whitespace-nowrap">{puede('documentos.descargar') && <><button className="boton-enlace mr-3" onClick={() => api.abrir(`/documentos/${d.id}/archivo`).catch((e) => setErrorAccion(mensajeDeError(e)))}><Eye className="h-3.5 w-3.5" />Ver</button><button className="boton-enlace" onClick={() => api.descargar(`/documentos/${d.id}/archivo`, d.nombre_original, { descargar: 'true' }).catch((e) => setErrorAccion(mensajeDeError(e)))}><Download className="h-3.5 w-3.5" />Descargar</button></>}</td></tr>
          ))}</tbody>
        </Tabla>
      </Tarjeta>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Historial cronológico">
          <ol className="space-y-3 border-l-2 border-oro-500/60 pl-4">
            {t.historial.map((h: any) => <li key={h.id}><p className="text-sm font-medium">{h.detalle || humanizar(h.accion)}</p><p className="text-xs text-gray-500">{fechaHora(h.fecha)} · {h.usuario ?? 'Sistema'}{h.visible_ciudadano ? '' : ' · interno'}</p></li>)}
          </ol>
        </Tarjeta>
        <Tarjeta titulo="Asignaciones">
          {!t.asignaciones.length ? <p className="text-sm text-gray-500">Sin asignaciones registradas.</p> : <ul className="space-y-2 text-sm">{t.asignaciones.map((a: any) => <li key={a.id}><b>{a.trabajador}</b>{a.vigente ? <span className="ml-1 rounded bg-green-100 px-1 text-xs text-green-800">vigente</span> : null}<span className="block text-xs text-gray-500">{fechaHora(a.fecha_asignacion)} · {a.motivo}</span></li>)}</ul>}
        </Tarjeta>
      </div>

      <Modal abierto={!!accion} titulo={accion ? titulos[accion] : ''} alCerrar={() => setAccion(null)}>
        <form onSubmit={ejecutar} className="space-y-3">
          {errorAccion && <Alerta>{errorAccion}</Alerta>}
          {accion === 'estado' && <Selector etiqueta="Nuevo estado" value={valor} onChange={(e) => setValor(e.target.value)} required vacio="Seleccione…" opciones={t.transiciones_permitidas.map((x: any) => ({ valor: x.valor, texto: x.etiqueta }))} />}
          {accion === 'asignar' && <Selector etiqueta="Trabajador del área" value={valor} onChange={(e) => setValor(e.target.value)} required vacio="Seleccione…" opciones={trabajadoresArea.map((w: any) => ({ valor: w.id, texto: `${w.nombres} ${w.apellidos} — ${w.cargo} (${w.tramites_abiertos} abiertos)` }))} />}
          {accion === 'derivar' && <Selector etiqueta="Área destino" value={valor} onChange={(e) => setValor(e.target.value)} required vacio="Seleccione…" opciones={(areas ?? []).filter((a) => a.id !== t.area_id && a.activa).map((a) => ({ valor: a.id, texto: a.nombre }))} />}
          {accion === 'prioridad' && <Selector etiqueta="Prioridad" value={valor} onChange={(e) => setValor(e.target.value)} required vacio="Seleccione…" opciones={OPCIONES_PRIORIDAD} ayuda={`Sugerida por el sistema: ${p?.prioridad_sugerida ? ETIQUETAS_PRIORIDAD[p.prioridad_sugerida] : 'sin sugerencia'}`} />}
          <AreaTexto etiqueta={accion === 'estado' ? 'Observación (obligatoria para observado o rechazado)' : accion === 'prioridad' ? 'Justificación (obligatoria, mínimo 10 caracteres)' : accion === 'anular' ? 'Motivo de la anulación (mínimo 10 caracteres)' : 'Motivo'} value={texto} onChange={(e) => setTexto(e.target.value)} required={accion !== 'asignar' && accion !== 'estado'} />
          <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => setAccion(null)}>Cancelar</button><button className={accion === 'anular' ? 'boton-peligro' : 'boton-primario'}>Confirmar</button></div>
        </form>
      </Modal>
    </div>
  );
}
