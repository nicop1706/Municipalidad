import { Landmark } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alerta } from '../../componentes/basicos';
import { Entrada } from '../../componentes/formularios';
import { useAutenticacion } from '../../contextos/autenticacion';
import { mensajeDeError } from '../../servicios/api';
import { destinoSegunRol } from '../publico/DisenoPublico';

export default function Ingreso() {
  const { iniciarSesion } = useAutenticacion();
  const navegar = useNavigate();
  const ubicacion = useLocation() as { state?: { desde?: string } };
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setEnviando(true);
    try { const u = await iniciarSesion(correo, contrasena); navegar(ubicacion.state?.desde ?? destinoSegunRol(u.roles), { replace: true }); }
    catch (err) { setError(mensajeDeError(err)); }
    finally { setEnviando(false); }
  };
  return (
    <div className="mx-auto max-w-sm">
      <span aria-hidden="true" className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-oro-500 text-white ring-2 ring-oro-500 ring-offset-4 ring-offset-[#dbe8e7]"><Landmark className="h-6 w-6" /></span>
      <h1 className="mb-1 text-center">Ingresar a Municipalidad de Yau</h1>
      <p className="mb-5 text-center text-sm text-gray-500">Use su correo y contraseña institucionales o de ciudadano.</p>
      <form onSubmit={enviar} className="tarjeta space-y-3">
        {error && <Alerta>{error}</Alerta>}
        <Entrada etiqueta="Correo electrónico" type="email" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} required />
        <Entrada etiqueta="Contraseña" type="password" autoComplete="current-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} required />
        <button className="boton-primario w-full" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
        <div className="flex justify-between text-sm"><Link className="boton-enlace" to="/recuperar">¿Olvidó su contraseña?</Link><Link className="boton-enlace" to="/registro">Crear cuenta</Link></div>
      </form>
    </div>
  );
}
