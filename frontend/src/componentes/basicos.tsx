import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert, X } from 'lucide-react';
import { ComponentType, ReactNode, useEffect } from 'react';
import { claseEstado, clasePrioridad, etiqueta, ETIQUETAS_ESTADO, ETIQUETAS_PRIORIDAD } from '../utilidades/formato';

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />{texto}</div>;
}

export function Alerta({ tipo = 'error', children, alCerrar }: { tipo?: 'error' | 'exito' | 'info' | 'aviso'; children: ReactNode; alCerrar?: () => void }) {
  const estilos = { error: 'border-l-4 border-red-500 bg-red-50 text-red-800', exito: 'border-l-4 border-green-500 bg-green-50 text-green-800', info: 'border-l-4 border-institucional-500 bg-white text-institucional-800', aviso: 'border-l-4 border-oro-500 bg-[#fbf5df] text-institucional-900' }[tipo];
  const Icono = tipo === 'exito' ? CheckCircle2 : tipo === 'error' ? AlertCircle : tipo === 'aviso' ? TriangleAlert : Info;
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm ${estilos}`}>
      <Icono className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {alCerrar && <button onClick={alCerrar} aria-label="Cerrar aviso"><X className="h-4 w-4" /></button>}
    </div>
  );
}

export function EstadoVacio({ titulo, detalle, accion }: { titulo: string; detalle?: string; accion?: ReactNode }) {
  return <div className="rounded-[22px] border border-dashed border-institucional-200 bg-white/60 px-4 py-10 text-center"><p className="font-medium text-gray-700">{titulo}</p>{detalle && <p className="mt-1 text-sm text-gray-500">{detalle}</p>}{accion && <div className="mt-3">{accion}</div>}</div>;
}

export function Insignia({ clase, children }: { clase: string; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${clase}`}>{children}</span>;
}
export const InsigniaEstado = ({ estado }: { estado: string }) => <Insignia clase={claseEstado(estado)}>{etiqueta(ETIQUETAS_ESTADO, estado)}</Insignia>;
export const InsigniaPrioridad = ({ prioridad }: { prioridad: string }) => <Insignia clase={clasePrioridad(prioridad)}>{etiqueta(ETIQUETAS_PRIORIDAD, prioridad)}</Insignia>;

export function Tarjeta({ titulo, acciones, children, className = '' }: { titulo?: string; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`tarjeta ${className}`}>
      {(titulo || acciones) && <header className="mb-3 flex flex-wrap items-center justify-between gap-2">{titulo && <h2>{titulo}</h2>}{acciones}</header>}
      {children}
    </section>
  );
}

export function EncabezadoPagina({ titulo, descripcion, acciones, hero = false, etiqueta }: { titulo: string; descripcion?: string; acciones?: ReactNode; hero?: boolean; etiqueta?: string }) {
  if (hero) return (
    <section className="relative mb-5 overflow-hidden rounded-[22px] bg-institucional-600 px-7 py-6 text-white">
      <svg aria-hidden="true" viewBox="0 0 300 150" className="pointer-events-none absolute right-0 top-0 h-full w-72 opacity-50"><path d="M0 120 C60 60 120 130 180 80 S260 40 300 20" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" /><path d="M0 140 C60 90 130 150 190 108 S260 80 300 52" fill="none" stroke="#fff" strokeOpacity=".2" strokeWidth="1.6" /></svg>
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {etiqueta && <p className="mb-1 text-[13px] font-light text-white/85">{etiqueta}</p>}
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{titulo}</h1>
          {descripcion && <p className="mt-1 max-w-3xl text-sm text-white/90">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
    </section>
  );
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>{descripcion && <p className="mt-1 max-w-3xl text-sm text-gray-500">{descripcion}</p>}</div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

/** Círculo con iniciales, como el avatar de la barra lateral. */
export function Avatar({ nombre, tam = 36 }: { nombre: string; tam?: number }) {
  const colores = ['#8fb8ae', '#c9a96a', '#6f9fb8', '#b98d8d', '#7c9a7e', '#9a8fb8'];
  const ini = nombre.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  const c = colores[[...nombre].reduce((a, ch) => a + ch.charCodeAt(0), 0) % colores.length];
  return <span aria-hidden="true" style={{ width: tam, height: tam, background: c, fontSize: tam * 0.36 }} className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white">{ini}</span>;
}

/** Dato con icono en recuadro mostaza suave (detalles de trámite, convocatoria, etc.). */
export function DatoIcono({ icono: Icono, titulo, children }: { icono: ComponentType<{ className?: string }>; titulo: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3ecd2] text-oro-600"><Icono className="h-[18px] w-[18px]" /></span>
      <div className="min-w-0"><dt className="text-xs text-gray-500">{titulo}</dt><dd className="mt-0.5 break-words text-[15px] font-medium">{children}</dd></div>
    </div>
  );
}

/** Línea de avance por pasos; el paso actual va resaltado en mostaza. */
export function LineaAvance({ pasos, actual, excepcion }: { pasos: { id: string; titulo: string }[]; actual: string; excepcion?: string }) {
  const idx = pasos.findIndex((p) => p.id === actual);
  return (
    <ol aria-label="Avance" className="flex items-start">
      {pasos.map((p, i) => {
        const hecho = idx >= 0 && i < idx, activo = i === idx;
        return (
          <li key={p.id} aria-current={activo ? 'step' : undefined} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-3.5 h-[3px] w-full ${hecho || activo ? 'bg-oro-500' : 'bg-institucional-100'}`} />}
            <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${activo ? 'bg-oro-500 text-white ring-[6px] ring-oro-500/25' : hecho ? 'bg-institucional-600 text-white' : 'bg-institucional-100 text-institucional-700'}`}>{hecho ? '✓' : i + 1}</span>
            <span className={`mt-2 text-xs sm:text-[13px] ${activo ? 'font-semibold' : 'text-gray-500'}`}>{p.titulo}</span>
          </li>
        );
      })}
      {idx < 0 && excepcion && <li className="ml-3 self-center"><span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-800">{excepcion}</span></li>}
    </ol>
  );
}

/** Medidor semicircular de porcentaje (0–1) con degradado verde → rojo. */
export function Medidor({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  const v = Math.max(0, Math.min(1, valor)), largo = 188;
  return (
    <svg role="img" aria-label={`${etiqueta}: ${Math.round(v * 100)} por ciento`} width="150" height="96" viewBox="0 0 150 96">
      <defs><linearGradient id="medidor" x1="0" x2="1"><stop offset="0" stopColor="#43b86b" /><stop offset=".5" stopColor="#e7b93f" /><stop offset="1" stopColor="#d94a3a" /></linearGradient></defs>
      <path d="M15 84 A60 60 0 0 1 135 84" fill="none" stroke="#e3ebea" strokeWidth="14" strokeLinecap="round" />
      <path d="M15 84 A60 60 0 0 1 135 84" fill="none" stroke="url(#medidor)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${largo * v} ${largo + 10}`} />
      <text x="75" y="80" textAnchor="middle" fontSize="26" fontWeight="600" fill="#3d5750" fontFamily="Jost, sans-serif">{Math.round(v * 100)}%</text>
    </svg>
  );
}

export function Indicador({ titulo, valor, nota, tono = 'normal' }: { titulo: string; valor: ReactNode; nota?: string; tono?: 'normal' | 'alerta' | 'bueno' | 'oro' | 'oscuro' }) {
  const caja = tono === 'oro' ? 'bg-oro-500 text-white border-oro-500' : tono === 'oscuro' ? 'bg-institucional-600 text-white border-institucional-600' : 'bg-white text-institucional-800 border-white';
  const color = tono === 'alerta' ? 'text-red-700' : tono === 'bueno' ? 'text-green-700' : '';
  const sub = tono === 'oro' || tono === 'oscuro' ? 'text-white/85' : 'text-gray-500';
  return <div className={`relative overflow-hidden rounded-[22px] border px-5 py-4 shadow-sm ${caja}`}><p className={`text-[13px] ${sub}`}>{titulo}</p><p className={`mt-1 text-2xl font-semibold ${color}`}>{valor}</p>{nota && <p className={`mt-1 text-xs ${sub}`}>{nota}</p>}{(tono === 'oro' || tono === 'oscuro') && <svg aria-hidden="true" viewBox="0 0 140 80" className="absolute right-0 top-0 h-full w-32 opacity-60"><path d="M0 60 C30 20 60 70 90 36 S130 30 140 14" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.5" /><path d="M0 72 C30 42 60 80 90 54 S130 50 140 36" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.5" /></svg>}</div>;
}

export function Modal({ abierto, titulo, alCerrar, children, ancho = 'max-w-lg' }: { abierto: boolean; titulo: string; alCerrar: () => void; children: ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [abierto, alCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-institucional-900/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={`max-h-[90vh] w-full overflow-y-auto rounded-[22px] bg-white p-6 shadow-2xl ${ancho}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg">{titulo}</h2><button onClick={alCerrar} aria-label="Cerrar" className="rounded p-1 hover:bg-gray-100"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Pestanas({ valor, opciones, alCambiar }: { valor: string; opciones: { id: string; titulo: string }[]; alCambiar: (id: string) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-2 overflow-x-auto">
      {opciones.map((o) => (
        <button key={o.id} role="tab" aria-selected={valor === o.id} onClick={() => alCambiar(o.id)}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${valor === o.id ? 'bg-institucional-600 text-white' : 'bg-white text-gray-600 hover:bg-institucional-50'}`}>{o.titulo}</button>
      ))}
    </div>
  );
}

export function Paginador({ pagina, limite, total, alCambiar }: { pagina: number; limite: number; total: number; alCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / limite));
  if (total <= limite) return <p className="mt-2 text-xs text-gray-500">{total} registro(s)</p>;
  return (
    <div className="mt-3 flex items-center justify-between text-sm">
      <span className="text-gray-500">{total} registros · página {pagina} de {paginas}</span>
      <div className="flex gap-2">
        <button className="boton-secundario" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</button>
        <button className="boton-secundario" disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</button>
      </div>
    </div>
  );
}

export function Tabla({ children, vacio }: { children: ReactNode; vacio?: boolean }) {
  return <div className="overflow-x-auto rounded-[22px] bg-white p-2 shadow-sm">{vacio ? <p className="px-4 py-10 text-center text-sm text-gray-500">No hay registros para mostrar.</p> : <table className="tabla">{children}</table>}</div>;
}
