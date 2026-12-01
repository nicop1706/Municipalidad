import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { mensajeDeError } from '../servicios/api';

/** Carga datos asíncronos con estados de carga y error; permite recargar manualmente. */
export function usarDatos<T>(cargador: () => Promise<T>, deps: DependencyList = []) {
  const [datos, setDatos] = useState<T | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const version = useRef(0);
  const ejecutar = useCallback(() => {
    const mia = ++version.current;
    setCargando(true); setError(null);
    cargador()
      .then((d) => { if (mia === version.current) setDatos(d); })
      .catch((e) => { if (mia === version.current) setError(mensajeDeError(e)); })
      .finally(() => { if (mia === version.current) setCargando(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { ejecutar(); }, [ejecutar]);
  return { datos, cargando, error, recargar: ejecutar, fijar: setDatos };
}
