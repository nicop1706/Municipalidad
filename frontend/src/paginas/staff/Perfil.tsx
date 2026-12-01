import { FormEvent, useState } from 'react';
import { Alerta, EncabezadoPagina, Tarjeta } from '../../componentes/basicos';
import { Entrada } from '../../componentes/formularios';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, mensajeDeError } from '../../servicios/api';
import { ETIQUETAS_ROL, etiqueta } from '../../utilidades/formato';

export default function Perfil() {
  const { usuario, cerrarSesion } = useAutenticacion();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [msg, setMsg] = useState<{ t: 'exito' | 'error'; m: string } | null>(null);
  if (!usuario) return null;
  const cambiar = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (nueva !== repetir) { setMsg({ t: 'error', m: 'La confirmación no coincide con la nueva contraseña' }); return; }
    try { await api.post('/autenticacion/cambiar-contrasena', { contrasena_actual: actual, contrasena_nueva: nueva }); setMsg({ t: 'exito', m: 'Contraseña actualizada. Por seguridad se cerrará su sesión.' }); setTimeout(() => cerrarSesion(), 1800); }
    catch (err) { setMsg({ t: 'error', m: mensajeDeError(err) }); }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina titulo="Mi cuenta" />
      <Tarjeta titulo="Datos de la cuenta"><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-gray-500">Nombre</dt><dd>{usuario.nombres} {usuario.apellidos}</dd></div><div><dt className="text-gray-500">Correo</dt><dd>{usuario.correo}</dd></div><div><dt className="text-gray-500">Rol</dt><dd>{usuario.roles.map((r) => etiqueta(ETIQUETAS_ROL, r)).join(', ')}</dd></div></dl></Tarjeta>
      <Tarjeta titulo="Cambiar contraseña" className="mt-4">
        <form onSubmit={cambiar} className="space-y-3">{msg && <Alerta tipo={msg.t}>{msg.m}</Alerta>}
          <Entrada etiqueta="Contraseña actual" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} required />
          <Entrada etiqueta="Nueva contraseña" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} required ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." />
          <Entrada etiqueta="Repetir nueva contraseña" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} required />
          <button className="boton-primario">Actualizar contraseña</button></form>
      </Tarjeta>
    </div>
  );
}
