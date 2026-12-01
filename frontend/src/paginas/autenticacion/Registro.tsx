import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alerta } from '../../componentes/basicos';
import { Entrada, Selector } from '../../componentes/formularios';
import { useAutenticacion } from '../../contextos/autenticacion';
import { api, almacenToken, mensajeDeError } from '../../servicios/api';

export default function Registro() {
  const [params] = useSearchParams();
  const [tipo, setTipo] = useState<'ciudadano' | 'postulante'>(params.get('tipo') === 'postulante' ? 'postulante' : 'ciudadano');
  const [f, setF] = useState({ tipo_documento: 'DNI', numero_documento: '', nombres: '', apellidos: '', correo: '', telefono: '', contrasena: '', consentimiento_datos: false });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { iniciarSesion } = useAutenticacion();
  const navegar = useNavigate();
  const cambiar = (campo: string) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value });

  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setEnviando(true);
    try {
      almacenToken.borrar();
      await api.post(tipo === 'ciudadano' ? '/autenticacion/registro-ciudadano' : '/autenticacion/registro-postulante', { ...f, telefono: f.telefono || null });
      await iniciarSesion(f.correo, f.contrasena);
      navegar(tipo === 'ciudadano' ? '/portal' : '/postulante', { replace: true });
    } catch (err) { setError(mensajeDeError(err)); }
    finally { setEnviando(false); }
  };
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-center">Crear cuenta</h1>
      <form onSubmit={enviar} className="tarjeta grid gap-3 sm:grid-cols-2">
        {error && <div className="sm:col-span-2"><Alerta>{error}</Alerta></div>}
        <div className="sm:col-span-2"><Selector etiqueta="Tipo de cuenta" value={tipo} onChange={(e) => setTipo(e.target.value as 'ciudadano' | 'postulante')} opciones={[{ valor: 'ciudadano', texto: 'Ciudadano (presentar y seguir trámites)' }, { valor: 'postulante', texto: 'Postulante (postular a convocatorias)' }]} /></div>
        <Selector etiqueta="Tipo de documento" value={f.tipo_documento} onChange={cambiar('tipo_documento')} opciones={[{ valor: 'DNI', texto: 'DNI' }, { valor: 'CE', texto: 'Carné de extranjería' }, { valor: 'PASAPORTE', texto: 'Pasaporte' }]} />
        <Entrada etiqueta="Número de documento" value={f.numero_documento} onChange={cambiar('numero_documento')} required maxLength={15} />
        <Entrada etiqueta="Nombres" value={f.nombres} onChange={cambiar('nombres')} required />
        <Entrada etiqueta="Apellidos" value={f.apellidos} onChange={cambiar('apellidos')} required />
        <Entrada etiqueta="Correo electrónico" type="email" value={f.correo} onChange={cambiar('correo')} required />
        <Entrada etiqueta="Teléfono (opcional)" value={f.telefono} onChange={cambiar('telefono')} />
        <div className="sm:col-span-2"><Entrada etiqueta="Contraseña" type="password" autoComplete="new-password" value={f.contrasena} onChange={cambiar('contrasena')} required ayuda="Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo." /></div>
        <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1" checked={f.consentimiento_datos} onChange={(e) => setF({ ...f, consentimiento_datos: e.target.checked })} />Autorizo el tratamiento de mis datos personales para la gestión de mis trámites o postulaciones, conforme a la Ley N.° 29733 de Protección de Datos Personales.</label>
        <div className="flex items-center justify-between sm:col-span-2"><Link to="/ingresar" className="boton-enlace">Ya tengo cuenta</Link><button className="boton-primario" disabled={enviando || !f.consentimiento_datos}>{enviando ? 'Registrando…' : 'Crear cuenta'}</button></div>
      </form>
    </div>
  );
}
