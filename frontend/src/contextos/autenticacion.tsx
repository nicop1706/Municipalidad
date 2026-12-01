import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { almacenToken, api, registrarExpiracion } from '../servicios/api';
import type { UsuarioSesion } from '../tipos';

interface ValorAutenticacion {
  usuario: UsuarioSesion | null;
  cargando: boolean;
  puede: (...permisos: string[]) => boolean;
  iniciarSesion: (correo: string, contrasena: string) => Promise<UsuarioSesion>;
  cerrarSesion: () => Promise<void>;
}

const Contexto = createContext<ValorAutenticacion | null>(null);

export function ProveedorAutenticacion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState<boolean>(!!almacenToken.leer());

  useEffect(() => {
    registrarExpiracion(() => setUsuario(null));
    if (!almacenToken.leer()) return;
    api.get<{ usuario: UsuarioSesion }>('/autenticacion/perfil')
      .then((r) => setUsuario(r.usuario))
      .catch(() => almacenToken.borrar())
      .finally(() => setCargando(false));
  }, []);

  const iniciarSesion = useCallback(async (correo: string, contrasena: string) => {
    const r = await api.post<{ token: string; usuario: UsuarioSesion }>('/autenticacion/iniciar-sesion', { correo, contrasena });
    almacenToken.guardar(r.token);
    setUsuario(r.usuario);
    return r.usuario;
  }, []);

  const cerrarSesion = useCallback(async () => {
    try { await api.post('/autenticacion/cerrar-sesion'); } catch { /* la sesión local se cierra igualmente */ }
    almacenToken.borrar();
    setUsuario(null);
  }, []);

  const valor = useMemo<ValorAutenticacion>(() => ({
    usuario, cargando, iniciarSesion, cerrarSesion,
    puede: (...p) => !!usuario && p.every((x) => usuario.permisos.includes(x)),
  }), [usuario, cargando, iniciarSesion, cerrarSesion]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAutenticacion(): ValorAutenticacion {
  const c = useContext(Contexto);
  if (!c) throw new Error('useAutenticacion debe usarse dentro de ProveedorAutenticacion');
  return c;
}
