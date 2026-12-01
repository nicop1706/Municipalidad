import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProveedorAutenticacion } from '../src/contextos/autenticacion';
import Ingreso from '../src/paginas/autenticacion/Ingreso';
import Asistente from '../src/paginas/publico/Asistente';
import Protegida, { ConPermiso } from '../src/rutas/Protegida';
import { almacenToken } from '../src/servicios/api';

afterEach(() => { cleanup(); vi.restoreAllMocks(); sessionStorage.clear(); });
const json = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });
const usuario = (roles: string[], permisos: string[] = []) => ({ id: 1, correo: 'x@demo.local', nombres: 'Ana', apellidos: 'Prueba', roles, permisos, areaId: null, trabajadorId: null });

function montar(inicial: string) {
  return render(
    <MemoryRouter initialEntries={[inicial]}>
      <ProveedorAutenticacion>
        <Routes>
          <Route path="/ingresar" element={<Ingreso />} />
          <Route element={<Protegida espacio="personal" />}><Route path="/app/panel" element={<h1>Panel interno</h1>} /><Route path="/app/auditoria" element={<ConPermiso permisos={['auditoria.ver']}><h1>Auditoría</h1></ConPermiso>} /></Route>
          <Route path="/portal" element={<h1>Mi portal</h1>} />
        </Routes>
      </ProveedorAutenticacion>
    </MemoryRouter>,
  );
}

describe('interfaz', () => {
  it('redirige a ingresar cuando no hay sesión', async () => {
    montar('/app/panel');
    expect(await screen.findByRole('heading', { name: /Ingresar a Municipalidad de Yau/ })).toBeInTheDocument();
  });

  it('muestra el mensaje del servidor si las credenciales son incorrectas', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'Credenciales incorrectas' }, 401));
    montar('/ingresar');
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'mala' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas');
    expect(almacenToken.leer()).toBeNull();
  });

  it('inicia sesión de personal y entra al panel', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ token: 't', usuario: usuario(['administrador_general'], ['panel.ver']) }));
    montar('/ingresar');
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@demo.local' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Demo2026!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Panel interno' })).toBeInTheDocument());
    expect(almacenToken.leer()).toBe('t');
  });

  it('un ciudadano no puede entrar a las rutas del personal', async () => {
    almacenToken.guardar('t');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ usuario: usuario(['ciudadano']) }));
    montar('/app/panel');
    expect(await screen.findByRole('heading', { name: 'Mi portal' })).toBeInTheDocument();
  });

  it('sin permiso se muestra acceso restringido', async () => {
    almacenToken.guardar('t');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ usuario: usuario(['personal_administrativo'], ['panel.ver']) }));
    montar('/app/auditoria');
    expect(await screen.findByText(/no tiene permiso/i)).toBeInTheDocument();
  });

  it('el asistente envía la consulta y muestra la respuesta del servidor', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ respuesta: 'El plazo referencial es de 15 días.', sugerencias: [] }));
    render(<Asistente />);
    fireEvent.change(screen.getByLabelText('Escriba su consulta'), { target: { value: 'plazo licencia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('El plazo referencial es de 15 días.')).toBeInTheDocument();
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)).toEqual({ mensaje: 'plazo licencia' });
  });
});
