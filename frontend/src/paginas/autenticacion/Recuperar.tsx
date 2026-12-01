import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alerta } from '../../componentes/basicos';
import { Entrada } from '../../componentes/formularios';
import { api, mensajeDeError } from '../../servicios/api';

export default function Recuperar() {
  const [params] = useSearchParams();
  const tokenUrl = params.get('token') ?? '';
  const [correo, setCorreo] = useState('');
  const [token, setToken] = useState(tokenUrl);
  const [nueva, setNueva] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modoToken, setModoToken] = useState(!!tokenUrl);

  const solicitar = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setMensaje(null);
    try {
      const r = await api.post<{ mensaje: string; modo_demostracion?: boolean; token_demostracion?: string }>('/autenticacion/recuperar-contrasena', { correo });
      setMensaje(r.mensaje);
      if (r.token_demostracion) { setToken(r.token_demostracion); setModoToken(true); setMensaje(`${r.mensaje}. Sin servicio de correo configurado: el código de restablecimiento se completó automáticamente.`); }
    } catch (err) { setError(mensajeDeError(err)); }
  };
  const restablecer = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setMensaje(null);
    try { const r = await api.post<{ mensaje: string }>('/autenticacion/restablecer-contrasena', { token, contrasena_nueva: nueva }); setMensaje(r.mensaje); setNueva(''); }
    catch (err) { setError(mensajeDeError(err)); }
  };
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-4 text-center">Recuperar contraseña</h1>
      <div className="tarjeta space-y-3">
        {mensaje && <Alerta tipo="exito">{mensaje}</Alerta>}{error && <Alerta>{error}</Alerta>}
        {!modoToken ? (
          <form onSubmit={solicitar} className="space-y-3"><Entrada etiqueta="Correo electrónico" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required /><button className="boton-primario w-full">Enviar instrucciones</button><button type="button" className="boton-enlace" onClick={() => setModoToken(true)}>Ya tengo un código</button></form>
        ) : (
          <form onSubmit={restablecer} className="space-y-3"><Entrada etiqueta="Código de restablecimiento" value={token} onChange={(e) => setToken(e.target.value)} required /><Entrada etiqueta="Nueva contraseña" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} required ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." /><button className="boton-primario w-full">Restablecer contraseña</button></form>
        )}
        <Link to="/ingresar" className="boton-enlace">Volver a ingresar</Link>
      </div>
    </div>
  );
}
