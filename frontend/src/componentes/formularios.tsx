import { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useId } from 'react';

export function Campo({ etiqueta, ayuda, error, children }: { etiqueta: string; ayuda?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="etiqueta">{etiqueta}</label>
      {children(id)}
      {ayuda && !error && <p className="mt-1 text-xs text-gray-500">{ayuda}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
type PropsEntrada = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: string; error?: string };
export function Entrada({ etiqueta, ayuda, error, ...r }: PropsEntrada) {
  return <Campo etiqueta={etiqueta} ayuda={ayuda} error={error}>{(id) => <input id={id} className="campo" {...r} />}</Campo>;
}
type PropsAreaTexto = TextareaHTMLAttributes<HTMLTextAreaElement> & { etiqueta: string; ayuda?: string; error?: string };
export function AreaTexto({ etiqueta, ayuda, error, ...r }: PropsAreaTexto) {
  return <Campo etiqueta={etiqueta} ayuda={ayuda} error={error}>{(id) => <textarea id={id} rows={3} className="campo" {...r} />}</Campo>;
}
type PropsSelector = SelectHTMLAttributes<HTMLSelectElement> & { etiqueta: string; opciones: { valor: string | number; texto: string }[]; vacio?: string; ayuda?: string };
export function Selector({ etiqueta, opciones, vacio, ayuda, ...r }: PropsSelector) {
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      {(id) => <select id={id} className="campo" {...r}>{vacio !== undefined && <option value="">{vacio}</option>}{opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select>}
    </Campo>
  );
}
/** Filtro compacto para barras de filtros (sin etiqueta visible, con aria-label). */
export function FiltroSelector({ etiqueta, valor, alCambiar, opciones, vacio }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; opciones: { valor: string | number; texto: string }[]; vacio: string }) {
  return <select aria-label={etiqueta} className="campo w-auto min-w-[9rem] rounded-full border-transparent bg-superficie px-4" value={valor} onChange={(e) => alCambiar(e.target.value)}><option value="">{vacio}</option>{opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select>;
}
export function BuscadorTexto({ valor, alCambiar, placeholder = 'Buscar…' }: { valor: string; alCambiar: (v: string) => void; placeholder?: string }) {
  return <input type="search" aria-label={placeholder} className="campo w-full rounded-full border-transparent bg-superficie px-4 sm:w-72" placeholder={placeholder} value={valor} onChange={(e) => alCambiar(e.target.value)} />;
}
