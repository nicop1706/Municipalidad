import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Cargando } from '../componentes/basicos';
import { useAutenticacion } from '../contextos/autenticacion';
import { destinoSegunRol } from '../paginas/publico/DisenoPublico';

const ROLES_EXTERNOS = ['ciudadano', 'postulante'];

/** Protege un grupo de rutas: exige sesión y el tipo de espacio correcto (personal, ciudadano o postulante). */
export default function Protegida({ espacio }: { espacio: 'personal' | 'ciudadano' | 'postulante' }) {
  const { usuario, cargando } = useAutenticacion();
  const ubicacion = useLocation();
  if (cargando) return <Cargando texto="Verificando sesión…" />;
  if (!usuario) return <Navigate to="/ingresar" replace state={{ desde: ubicacion.pathname + ubicacion.search }} />;
  const esExterno = usuario.roles.some((r) => ROLES_EXTERNOS.includes(r));
  const correcto = espacio === 'personal' ? !esExterno : usuario.roles.includes(espacio);
  if (!correcto) return <Navigate to={destinoSegunRol(usuario.roles)} replace />;
  return <Outlet />;
}

/** Exige un permiso concreto dentro del espacio del personal. */
export function ConPermiso({ permisos, children }: { permisos: string[]; children: JSX.Element }) {
  const { puede } = useAutenticacion();
  if (!puede(...permisos)) return <div className="tarjeta text-sm text-gray-700"><h1 className="mb-1">Acceso restringido</h1>Su rol no tiene permiso para ver esta sección.</div>;
  return children;
}
