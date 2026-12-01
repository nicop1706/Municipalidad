import { Landmark, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAutenticacion } from '../../contextos/autenticacion';

const enlaces = [
  { ruta: '/', texto: 'Inicio', fin: true }, { ruta: '/seguimiento', texto: 'Seguimiento de trámite' },
  { ruta: '/transparencia', texto: 'Transparencia' }, { ruta: '/convocatorias-publicas', texto: 'Convocatorias' }, { ruta: '/asistente', texto: 'Asistente virtual' },
];

export function destinoSegunRol(roles: string[]): string {
  if (roles.includes('ciudadano')) return '/portal';
  if (roles.includes('postulante')) return '/postulante';
  return '/app/panel';
}

export default function DisenoPublico() {
  const { usuario } = useAutenticacion();
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#dbe8e7]"><div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-44 h-[420px] w-[420px] rounded-full bg-oro-500" /><div aria-hidden="true" className="pointer-events-none absolute -right-56 top-24 h-[620px] w-[620px] rounded-full bg-[#e6f0ef]" />
      <header className="relative mx-auto mt-4 w-full max-w-6xl rounded-full bg-white shadow-sm">
        <div className="flex h-14 items-center justify-between pl-4 pr-2">
          <Link to="/" className="flex items-center gap-2 font-semibold text-institucional-800"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-oro-500 text-white"><Landmark className="h-4 w-4" /></span>Municipalidad de Yau</Link>
          <nav aria-label="Navegación pública" className="hidden items-center gap-1 md:flex">
            {enlaces.map((e) => <NavLink key={e.ruta} to={e.ruta} end={e.fin} className={({ isActive }) => `rounded-full px-3.5 py-1.5 text-sm ${isActive ? 'bg-institucional-600 font-medium text-white' : 'text-gray-600 hover:bg-institucional-50'}`}>{e.texto}</NavLink>)}
            {usuario ? <Link to={destinoSegunRol(usuario.roles)} className="boton-primario ml-2">Ir a mi espacio</Link> : <Link to="/ingresar" className="boton-primario ml-2">Ingresar</Link>}
          </nav>
          <button className="rounded-md p-2 hover:bg-gray-100 md:hidden" aria-label="Menú" onClick={() => setAbierto(!abierto)}>{abierto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </div>
        {abierto && <nav className="flex flex-col gap-1 rounded-b-3xl border-t border-gray-100 px-4 py-2 md:hidden" onClick={() => setAbierto(false)}>{enlaces.map((e) => <Link key={e.ruta} to={e.ruta} className="rounded-md px-3 py-2 text-sm hover:bg-gray-100">{e.texto}</Link>)}<Link to={usuario ? destinoSegunRol(usuario.roles) : '/ingresar'} className="boton-primario">{usuario ? 'Ir a mi espacio' : 'Ingresar'}</Link></nav>}
      </header>
      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-8"><Outlet /></main>
      <footer className="relative px-4 py-5 text-center text-xs text-institucional-700">
        Proyecto académico SENATI — caso de estudio Municipalidad Provincial de Yau. Los datos de demostración son sintéticos y no constituyen información oficial de la Municipalidad.
      </footer>
    </div>
  );
}
