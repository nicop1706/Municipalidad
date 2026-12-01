import { Send } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Alerta, EncabezadoPagina } from '../../componentes/basicos';
import { api, mensajeDeError } from '../../servicios/api';

interface Mensaje { de: 'usuario' | 'asistente'; texto: string }

export default function Asistente() {
  const [mensajes, setMensajes] = useState<Mensaje[]>([{ de: 'asistente', texto: 'Hola. Puedo orientarle sobre trámites, plazos y requisitos. Responderé solo con la información registrada en el sistema.' }]);
  const [sugerencias, setSugerencias] = useState<string[]>(['Licencia de funcionamiento', 'Copia certificada de acta', '¿Cómo consulto mi trámite?']);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => { fin.current?.scrollIntoView?.({ block: 'end' }); }, [mensajes]);

  const enviar = async (mensaje: string) => {
    if (!mensaje.trim()) return;
    setError(null); setMensajes((m) => [...m, { de: 'usuario', texto: mensaje }]); setTexto(''); setEnviando(true);
    try { const r = await api.post<{ respuesta: string; sugerencias: string[] }>('/publico/chatbot', { mensaje }); setMensajes((m) => [...m, { de: 'asistente', texto: r.respuesta }]); setSugerencias(r.sugerencias ?? []); }
    catch (e) { setError(mensajeDeError(e)); }
    finally { setEnviando(false); }
  };
  const alEnviar = (e: FormEvent) => { e.preventDefault(); enviar(texto); };
  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina titulo="Asistente virtual" descripcion="Asistente basado en reglas: no inventa información. Si no encuentra una respuesta, le indicará dónde consultar." />
      <div className="tarjeta flex h-[28rem] flex-col">
        <div className="flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {mensajes.map((m, i) => <div key={i} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.de === 'usuario' ? 'ml-auto bg-institucional-600 text-white' : 'bg-superficie text-gray-800'}`}>{m.texto}</div>)}
          {enviando && <div className="text-xs text-gray-500">Escribiendo…</div>}<div ref={fin} />
        </div>
        {error && <div className="mb-2"><Alerta>{error}</Alerta></div>}
        {sugerencias.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{sugerencias.map((s) => <button key={s} onClick={() => enviar(s)} className="rounded-full border border-institucional-200 px-3 py-1 text-xs text-institucional-700 hover:bg-institucional-50">{s}</button>)}</div>}
        <form onSubmit={alEnviar} className="flex gap-2"><input aria-label="Escriba su consulta" className="campo" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} placeholder="Escriba su consulta…" /><button className="boton-primario" disabled={enviando || !texto.trim()} aria-label="Enviar"><Send className="h-4 w-4" /></button></form>
      </div>
    </div>
  );
}
