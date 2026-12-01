import { Bell, ChevronRight, KeyRound, Landmark, LogOut, Menu, Search, UserCircle, X } from 'lucide-react';
import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAutenticacion } from '../contextos/autenticacion';
import { api } from '../servicios/api';
import { ETIQUETAS_ROL, etiqueta, fechaHora } from '../utilidades/formato';
import { GrupoNavegacion, NOMBRES_RUTA } from './navegacion';
import { Tramite } from '../tipos';

interface Notificacion { id: number; titulo: string; mensaje: string; leida: number; creado_en: string; tramite_id: number | null }

function Migas() {
  const { pathname } = useLocation();
  const partes = pathname.split('/').filter(Boolean);
  const acumulado = partes.map((p, i) => ({ ruta: '/' + partes.slice(0, i + 1).join('/'), texto: NOMBRES_RUTA[p] ?? (/^\d+$/.test(p) ? `N.° ${p}` : p) }));
  return (
    <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-1 text-xs text-gray-500">
      {acumulado.map((m, i) => (
        <span key={m.ruta} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3" />}
          {i === acumulado.length - 1 ? <span aria-current="page" className="font-medium text-gray-700">{m.texto}</span> : <Link to={m.ruta} className="hover:text-institucional-700 hover:underline">{m.texto}</Link>}
        </span>
      ))}
    </nav>
  );
}

function BuscadorGlobal() {
  const { puede } = useAutenticacion();
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState<{ tramites: Tramite[]; ciudadanos: any[] } | null>(null);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (texto.trim().length < 3) { setResultados(null); return; }
    const t = setTimeout(async () => {
      try {
        const [tr, ci] = await Promise.all([
          puede('tramites.ver') ? api.get<{ datos: Tramite[] }>('/tramites', { busqueda: texto.trim(), limite: 5 }) : Promise.resolve({ datos: [] as Tramite[] }),
          puede('ciudadanos.ver') ? api.get<{ datos: any[] }>('/ciudadanos', { busqueda: texto.trim(), limite: 5 }) : Promise.resolve({ datos: [] as any[] }),
        ]);
        setResultados({ tramites: tr.datos, ciudadanos: ci.datos }); setAbierto(true);
      } catch { setResultados(null); }
    }, 300);
    return () => clearTimeout(t);
  }, [texto, puede]);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f);
  }, []);

  const ir = (ruta: string) => { setAbierto(false); setTexto(''); navegar(ruta); };
  const enviar = (e: FormEvent) => { e.preventDefault(); if (texto.trim()) ir(`/app/tramites?busqueda=${encodeURIComponent(texto.trim())}`); };
  return (
    <div ref={caja} className="relative w-full max-w-md">
      <form onSubmit={enviar} role="search">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
        <input aria-label="Buscar trámites o ciudadanos" className="campo pl-9" placeholder="Buscar trámite, código o ciudadano…" value={texto} onChange={(e) => setTexto(e.target.value)} onFocus={() => resultados && setAbierto(true)} />
      </form>
      {abierto && resultados && (
        <div className="absolute z-40 mt-1 w-full rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
          {resultados.tramites.length === 0 && resultados.ciudadanos.length === 0 && <p className="px-2 py-3 text-sm text-gray-500">Sin coincidencias.</p>}
          {resultados.tramites.length > 0 && <p className="px-2 pt-1 text-xs font-semibold uppercase text-gray-500">Trámites</p>}
          {resultados.tramites.map((t) => <button key={t.id} onClick={() => ir(`/app/tramites/${t.id}`)} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-institucional-50"><span className="font-medium">{t.codigo}</span> · {t.asunto}</button>)}
          {resultados.ciudadanos.length > 0 && <p className="px-2 pt-2 text-xs font-semibold uppercase text-gray-500">Ciudadanos</p>}
          {resultados.ciudadanos.map((c) => <button key={c.id} onClick={() => ir(`/app/ciudadanos/${c.id}`)} className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-institucional-50">{c.apellidos}, {c.nombres}</button>)}
        </div>
      )}
    </div>
  );
}

function CentroNotificaciones({ rutaDetalle }: { rutaDetalle: (n: Notificacion) => string }) {
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const cargar = async () => {
    try { const r = await api.get<{ no_leidas: number; datos: Notificacion[] }>('/notificaciones', { limite: 8 }); setLista(r.datos); setNoLeidas(r.no_leidas); } catch { /* el centro se oculta si falla */ }
  };
  useEffect(() => { cargar(); const t = setInterval(cargar, 60_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f);
  }, []);
  const abrir = async (n: Notificacion) => { if (!n.leida) await api.post(`/notificaciones/${n.id}/leida`).catch(() => undefined); setAbierto(false); cargar(); navegar(rutaDetalle(n)); };
  const marcarTodas = async () => { await api.post('/notificaciones/marcar-todas').catch(() => undefined); cargar(); };
  return (
    <div ref={caja} className="relative">
      <button onClick={() => { setAbierto(!abierto); if (!abierto) cargar(); }} aria-label={`Notificaciones, ${noLeidas} sin leer`} className="relative rounded-md p-2 text-gray-600 hover:bg-gray-100">
        <Bell className="h-5 w-5" />
        {noLeidas > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">{noLeidas > 99 ? '99+' : noLeidas}</span>}
      </button>
      {abierto && (
        <div className="absolute right-0 z-40 mt-1 w-80 max-w-[90vw] rounded-md border border-gray-200 bg-white shadow-md">
          <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2"><span className="text-sm font-semibold">Notificaciones</span>{noLeidas > 0 && <button onClick={marcarTodas} className="boton-enlace">Marcar todas como leídas</button>}</div>
          <ul className="max-h-80 overflow-y-auto">
            {lista.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">No tiene notificaciones.</li>}
            {lista.map((n) => (
              <li key={n.id}><button onClick={() => abrir(n)} className={`block w-full border-b border-gray-50 px-3 py-2 text-left hover:bg-gray-50 ${n.leida ? '' : 'bg-institucional-50/60'}`}>
                <p className="text-sm font-medium text-gray-900">{n.titulo}</p><p className="line-clamp-2 text-xs text-gray-600">{n.mensaje}</p><p className="mt-0.5 text-[11px] text-gray-400">{fechaHora(n.creado_en)}</p>
              </button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MenuUsuario({ rutaPerfil }: { rutaPerfil: string }) {
  const { usuario, cerrarSesion } = useAutenticacion();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f);
  }, []);
  if (!usuario) return null;
  const iniciales = `${usuario.nombres[0] ?? ''}${usuario.apellidos[0] ?? ''}`.toUpperCase();
  return (
    <div ref={caja} className="relative">
      <button onClick={() => setAbierto(!abierto)} aria-haspopup="menu" aria-expanded={abierto} className="flex items-center gap-2 rounded-md p-1 hover:bg-gray-100">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-oro-500 text-xs font-semibold text-white ring-2 ring-institucional-600 ring-offset-2">{iniciales}</span>
        <span className="hidden text-left leading-tight md:block"><span className="block text-sm font-medium">{usuario.nombres}</span><span className="block text-xs text-gray-500">{etiqueta(ETIQUETAS_ROL, usuario.roles[0])}</span></span>
      </button>
      {abierto && (
        <div role="menu" className="absolute right-0 z-40 mt-1 w-56 rounded-md border border-gray-200 bg-white py-1 shadow-md">
          <div className="border-b border-gray-100 px-3 py-2"><p className="truncate text-sm font-medium">{usuario.nombres} {usuario.apellidos}</p><p className="truncate text-xs text-gray-500">{usuario.correo}</p></div>
          <button role="menuitem" onClick={() => { setAbierto(false); navegar(rutaPerfil); }} className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"><KeyRound className="h-4 w-4" />Mi cuenta y contraseña</button>
          <button role="menuitem" onClick={async () => { await cerrarSesion(); navegar('/ingresar'); }} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-700 hover:bg-red-50"><LogOut className="h-4 w-4" />Cerrar sesión</button>
        </div>
      )}
    </div>
  );
}

export function Maquetacion({ menu, rutaPerfil, rutaNotificacion, conBuscador, marca = 'Municipalidad de Yau' }: { menu: GrupoNavegacion[]; rutaPerfil: string; rutaNotificacion: (n: Notificacion) => string; conBuscador: boolean; marca?: string }) {
  const { puede } = useAutenticacion();
  const [movil, setMovil] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMovil(false), [pathname]);
  const visible = (i: GrupoNavegacion['items'][number]) => (!i.permisos || puede(...i.permisos)) && (!i.cualquiera || i.cualquiera.some((p) => puede(p)));
  const grupos = menu.map((g) => ({ ...g, items: g.items.filter(visible) })).filter((g) => g.items.length);

  const barra: ReactNode = (
    <nav aria-label="Menú principal" className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <p className="mb-1 px-2 text-[11px] font-medium uppercase tracking-widest text-oro-500">{g.titulo}</p>
          {g.items.map((i) => (
            <NavLink key={i.ruta} to={i.ruta} end={['/portal', '/postulante'].includes(i.ruta)} className={({ isActive }) => `flex items-center gap-3 rounded-full px-3 py-2 text-sm ${isActive ? 'bg-superficie font-medium text-institucional-800' : 'text-white hover:bg-white/10'}`}>
              <i.icono className="h-4 w-4 shrink-0 text-oro-500" />{i.titulo}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
  const { usuario } = useAutenticacion();
  const ini = usuario ? `${usuario.nombres[0] ?? ''}${usuario.apellidos[0] ?? ''}`.toUpperCase() : '';
  const logo = (
    <div className="px-5 pb-5 pt-8 text-center">
      <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-oro-500 text-xl font-semibold text-white ring-2 ring-oro-500 ring-offset-4 ring-offset-institucional-600">{ini || <Landmark className="h-6 w-6" />}</span>
      <p className="mt-4 text-[15px] font-medium uppercase tracking-wider text-white">{usuario ? `${usuario.nombres} ${usuario.apellidos}` : marca}</p>
      <p className="mt-1 truncate text-[11px] font-light text-white/80">{usuario?.correo}</p>
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-oro-400"><Landmark className="h-3 w-3" />{marca}</p>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#dbe8e7] lg:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-44 hidden h-[420px] w-[420px] rounded-full bg-oro-500 lg:block" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-56 top-24 hidden h-[620px] w-[620px] rounded-full bg-[#e6f0ef] lg:block" />
      <div className="relative mx-auto flex min-h-screen max-w-[1500px] bg-superficie lg:min-h-[calc(100vh-4rem)] lg:rounded-[28px] lg:shadow-[0_30px_60px_rgba(61,87,80,0.22)]">
        <aside className="sticky top-8 hidden h-[calc(100vh-4rem)] w-64 shrink-0 flex-col overflow-hidden rounded-[28px] bg-institucional-600 lg:flex">{logo}{barra}<p className="border-t border-white/10 px-5 py-4 text-[11px] text-white/80">Las recomendaciones algorítmicas no sustituyen las decisiones administrativas.</p></aside>
        {movil && (
          <div className="fixed inset-0 z-50 flex lg:hidden"><div className="flex w-72 max-w-[85vw] flex-col bg-institucional-600">{logo}{barra}</div><button aria-label="Cerrar menú" className="flex-1 bg-gray-900/40" onClick={() => setMovil(false)} /></div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 rounded-t-[28px] bg-superficie/90 px-3 backdrop-blur sm:px-6">
            <button className="rounded-md p-2 hover:bg-white/60 lg:hidden" aria-label="Abrir menú" onClick={() => setMovil(true)}>{movil ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
            <div className="flex flex-1 items-center">{conBuscador && <BuscadorGlobal />}</div>
            <CentroNotificaciones rutaDetalle={rutaNotificacion} />
            <MenuUsuario rutaPerfil={rutaPerfil} />
          </header>
          <main className="flex-1 px-3 pb-6 pt-2 sm:px-6"><div className="mb-3"><Migas /></div><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
export { UserCircle };
