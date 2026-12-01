import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import Aplicacion from './aplicacion';
import { ProveedorAutenticacion } from './contextos/autenticacion';
import './estilos/global.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorAutenticacion>
        <Aplicacion />
      </ProveedorAutenticacion>
    </BrowserRouter>
  </StrictMode>,
);
