import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alerta, Cargando, EncabezadoPagina, Indicador, Insignia, Pestanas, Tabla, Tarjeta } from '../../componentes/basicos';
import { usarDatos } from '../../componentes/usarDatos';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { fechaHora, humanizar, numero, porcentaje } from '../../utilidades/formato';

const NOMBRES_MODELO: Record<string, string> = { tiempo_atencion: 'Tiempo de atención (regresión)', riesgo_retraso: 'Riesgo de retraso (clasificación)', prioridad: 'Prioridad sugerida (clasificación)', anomalias: 'Detección de anomalías' };

function valorMetrica(v: unknown): string {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(3);
  if (v === null || v === undefined) return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export default function Predicciones() {
  const { puede } = useAutenticacion();
  const [vista, setVista] = useState('resumen');
  const [msg, setMsg] = useState<{ t: 'exito' | 'error' | 'aviso'; m: string } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const resumen = usarDatos(() => api.get<any>('/predicciones/resumen'));
  const modelos = usarDatos(() => api.get<any>('/predicciones/modelos'));
  const anomalias = usarDatos(() => api.get<any[]>('/predicciones/anomalias'));

  const correr = async (fn: () => Promise<any>, ok: string) => {
    setMsg(null); setTrabajando(true);
    try { await fn(); setMsg({ t: 'exito', m: ok }); resumen.recargar(); modelos.recargar(); anomalias.recargar(); }
    catch (e) { setMsg({ t: 'error', m: mensajeDeError(e) }); }
    finally { setTrabajando(false); }
  };
  const r = resumen.datos;
  return (
    <div>
      <EncabezadoPagina titulo="Predicciones y anomalías" descripcion="Los modelos apoyan la priorización; no deciden. Si no hay suficientes trámites reales finalizados, se entrenan con datos sintéticos de demostración y se indica expresamente." acciones={<>
        {puede('predicciones.ejecutar') && <button className="boton-secundario" disabled={trabajando} onClick={() => correr(() => api.post('/predicciones/ejecutar', { todos_abiertos: true }), 'Predicciones recalculadas para los trámites abiertos')}>{trabajando ? 'Procesando…' : 'Recalcular predicciones'}</button>}
        {puede('predicciones.ejecutar') && <button className="boton-primario" disabled={trabajando} onClick={() => correr(() => api.post('/predicciones/entrenar', {}), 'Modelos reentrenados')}>Reentrenar modelos</button>}</>} />
      {msg && <div className="mb-3"><Alerta tipo={msg.t}>{msg.m}</Alerta></div>}
      <Pestanas valor={vista} alCambiar={setVista} opciones={[{ id: 'resumen', titulo: 'Resumen' }, { id: 'modelos', titulo: 'Modelos y métricas' }, { id: 'anomalias', titulo: 'Anomalías detectadas' }]} />
      {vista === 'resumen' && (resumen.cargando && !r ? <Cargando /> : r && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Indicador tono="oro" titulo="Trámites abiertos" valor={r.abiertos} /><Indicador tono="oscuro" titulo="Con predicción" valor={r.con_prediccion} />
          <Indicador titulo={`En riesgo (≥ ${porcentaje(r.umbral_riesgo)})`} valor={r.en_riesgo} tono="alerta" /><Indicador titulo="Anomalías" valor={r.anomalias} tono="alerta" /><Indicador titulo="Días estimados (prom.)" valor={numero(r.promedio_dias_estimados)} />
        </div>))}
      {vista === 'modelos' && (modelos.cargando && !modelos.datos ? <Cargando /> : modelos.datos && (
        <div className="space-y-4">
          {modelos.datos.error_motor && <Alerta>{modelos.datos.error_motor}</Alerta>}
          {modelos.datos.motor?.advertencias?.map((a: string, i: number) => <Alerta key={i} tipo="aviso">{a}</Alerta>)}
          {modelos.datos.motor?.entrenados && <p className="text-sm text-gray-600">Versión {modelos.datos.motor.version} · origen de datos: <b>{humanizar(modelos.datos.motor.origen_datos)}</b> · {modelos.datos.motor.filas} filas · entrenado {fechaHora(modelos.datos.motor.entrenado_en)}</p>}
          <div className="grid gap-4 lg:grid-cols-2">
            {modelos.datos.registrados.map((m: any) => (
              <Tarjeta key={m.id} titulo={NOMBRES_MODELO[m.nombre] ?? humanizar(m.nombre)} acciones={m.activo ? <Insignia clase="bg-green-100 text-green-800">activo</Insignia> : <Insignia clase="bg-gray-100 text-gray-600">anterior</Insignia>}>
                <p className="mb-2 text-sm text-gray-600">Algoritmo: <b>{m.algoritmo}</b> · {m.filas_entrenamiento} filas · {humanizar(m.origen_datos)}</p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">{Object.entries(m.metricas ?? {}).filter(([, v]) => typeof v !== 'object').map(([k, v]) => <div key={k} className="flex justify-between border-b border-gray-50"><dt className="text-gray-500">{humanizar(k)}</dt><dd className="font-medium">{valorMetrica(v)}</dd></div>)}</dl>
                <p className="mt-2 text-xs text-gray-400">Entrenado {fechaHora(m.entrenado_en)}</p>
              </Tarjeta>))}
          </div>
          {modelos.datos.registrados.some((m: any) => m.nombre === 'prioridad') && <Alerta tipo="info">La métrica del modelo de prioridad mide cuánto reproduce la política institucional transparente con la que se etiquetó; no mide exactitud frente a decisiones humanas.</Alerta>}
        </div>))}
      {vista === 'anomalias' && (anomalias.cargando && !anomalias.datos ? <Cargando /> : (
        <Tabla vacio={!anomalias.datos?.length}><thead><tr><th>Trámite</th><th>Asunto</th><th>Área</th><th>Motivos</th><th>Detectado</th></tr></thead>
          <tbody>{anomalias.datos?.map((a) => <tr key={a.id}><td><Link className="boton-enlace" to={`/app/tramites/${a.id}`}>{a.codigo}</Link></td><td>{a.asunto}</td><td>{a.area}</td><td><ul className="list-inside list-disc text-xs">{a.motivos_anomalia.map((m: string, i: number) => <li key={i}>{m}</li>)}</ul></td><td>{fechaHora(a.creado_en)}</td></tr>)}</tbody></Tabla>))}
    </div>
  );
}
