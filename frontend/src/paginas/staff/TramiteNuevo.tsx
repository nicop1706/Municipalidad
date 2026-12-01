import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alerta, EncabezadoPagina, Tarjeta } from '../../componentes/basicos';
import { AreaTexto, Entrada, Selector } from '../../componentes/formularios';
import { usarDatos } from '../../componentes/usarDatos';
import { api, mensajeDeError } from '../../servicios/api';
import { Categoria } from '../../tipos';

export default function TramiteNuevo() {
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const { datos: categorias } = usarDatos(() => api.get<Categoria[]>('/tramites/categorias'));
  const [documento, setDocumento] = useState('');
  const [ciudadano, setCiudadano] = useState<{ id: number; nombres: string; apellidos: string } | null>(null);
  const [categoria, setCategoria] = useState('');
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const idParam = params.get('ciudadano_id');
  const buscar = async () => {
    setError(null); setCiudadano(null);
    try { setCiudadano(await api.get(`/ciudadanos/documento/${encodeURIComponent(documento.trim())}`)); }
    catch (e) { setError(mensajeDeError(e)); }
  };
  const usarId = idParam && !ciudadano ? Number(idParam) : ciudadano?.id;
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    if (!usarId) { setError('Seleccione un ciudadano buscándolo por su documento'); return; }
    try { const r = await api.post<{ id: number }>('/tramites', { ciudadano_id: usarId, categoria_id: Number(categoria), asunto, descripcion: descripcion || null }); setAviso('Trámite registrado'); navegar(`/app/tramites/${r.id}`); }
    catch (err) { setError(mensajeDeError(err)); }
  };
  const cat = categorias?.find((c) => String(c.id) === categoria);
  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina titulo="Registrar trámite" descripcion="El área, el plazo y la complejidad se determinan por la categoría. El trámite se asigna al trabajador con menor carga del área." />
      <form onSubmit={enviar} className="space-y-4">
        {error && <Alerta>{error}</Alerta>}{aviso && <Alerta tipo="exito">{aviso}</Alerta>}
        <Tarjeta titulo="1. Ciudadano">
          {idParam && !ciudadano ? <p className="text-sm">Ciudadano seleccionado (N.° interno {idParam}).</p> : (
            <div className="flex flex-wrap items-end gap-2"><div className="min-w-[12rem] flex-1"><Entrada etiqueta="Número de documento" value={documento} onChange={(e) => setDocumento(e.target.value)} /></div><button type="button" className="boton-secundario" onClick={buscar} disabled={documento.trim().length < 6}>Buscar</button></div>
          )}
          {ciudadano && <p className="mt-2 text-sm text-green-700">Seleccionado: {ciudadano.apellidos}, {ciudadano.nombres}</p>}
        </Tarjeta>
        <Tarjeta titulo="2. Datos del trámite">
          <div className="space-y-3">
            <Selector etiqueta="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)} required vacio="Seleccione…" opciones={(categorias ?? []).filter((c) => c.activa).map((c) => ({ valor: c.id, texto: `${c.nombre} (${c.area})` }))} ayuda={cat ? `Plazo: ${cat.plazo_dias} días · Documentos requeridos: ${cat.documentos_requeridos}` : undefined} />
            <Entrada etiqueta="Asunto" value={asunto} onChange={(e) => setAsunto(e.target.value)} required minLength={5} maxLength={200} />
            <AreaTexto etiqueta="Descripción" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={5000} />
          </div>
        </Tarjeta>
        <div className="flex justify-end gap-2"><button type="button" className="boton-secundario" onClick={() => navegar(-1)}>Cancelar</button><button className="boton-primario">Registrar trámite</button></div>
      </form>
    </div>
  );
}
