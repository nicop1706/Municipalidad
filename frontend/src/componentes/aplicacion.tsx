import { Navigate, Route, Routes } from 'react-router-dom';
import { Maquetacion } from './componentes/Maquetacion';
import { MENU_CIUDADANO, MENU_PERSONAL, MENU_POSTULANTE } from './componentes/navegacion';
import { useAutenticacion } from './contextos/autenticacion';
import Ingreso from './paginas/autenticacion/Ingreso';
import Recuperar from './paginas/autenticacion/Recuperar';
import Registro from './paginas/autenticacion/Registro';
import { ConvocatoriasPostulante, MisPostulaciones } from './paginas/portal/PortalPostulante';
import { DetalleTramitePortal, MisTramites, NuevoTramitePortal, PerfilCiudadano } from './paginas/portal/PortalCiudadano';
import Asistente from './paginas/publico/Asistente';
import ConvocatoriasPublicas from './paginas/publico/ConvocatoriasPublicas';
import DisenoPublico, { destinoSegunRol } from './paginas/publico/DisenoPublico';
import Inicio from './paginas/publico/Inicio';
import SeguimientoPublico from './paginas/publico/Seguimiento';
import Transparencia from './paginas/publico/Transparencia';
import Areas from './paginas/staff/Areas';
import Auditoria from './paginas/staff/Auditoria';
import Bandeja from './paginas/staff/Bandeja';
import Ciudadanos, { CiudadanoDetalle } from './paginas/staff/Ciudadanos';
import Configuracion from './paginas/staff/Configuracion';
import Convocatorias, { ConvocatoriaDetalle } from './paginas/staff/Convocatorias';
import Documentos, { DocumentoDetalle } from './paginas/staff/Documentos';
import Notificaciones from './paginas/staff/Notificaciones';
import Panel from './paginas/staff/Panel';
import Perfil from './paginas/staff/Perfil';
import Postulantes, { PostulanteDetalle } from './paginas/staff/Postulantes';
import Predicciones from './paginas/staff/Predicciones';
import Reportes from './paginas/staff/Reportes';
import Seleccion, { PostulacionDetalle, ResultadosConvocatoria } from './paginas/staff/Seleccion';
import TramiteDetalle from './paginas/staff/TramiteDetalle';
import TramiteNuevo from './paginas/staff/TramiteNuevo';
import Tramites from './paginas/staff/Tramites';
import Protegida, { ConPermiso } from './rutas/Protegida';

const P = (permisos: string[], el: JSX.Element) => <ConPermiso permisos={permisos}>{el}</ConPermiso>;

function PaginaNoEncontrada() {
  const { usuario } = useAutenticacion();
  return <div className="mx-auto max-w-md py-16 text-center"><h1>Página no encontrada</h1><p className="mt-2 text-sm text-gray-500">La dirección que busca no existe o fue movida.</p><a className="boton-primario mt-4" href={usuario ? destinoSegunRol(usuario.roles) : '/'}>Volver al inicio</a></div>;
}

export default function Aplicacion() {
  return (
    <Routes>
      <Route element={<DisenoPublico />}>
        <Route index element={<Inicio />} />
        <Route path="seguimiento" element={<SeguimientoPublico />} />
        <Route path="transparencia" element={<Transparencia />} />
        <Route path="convocatorias-publicas" element={<ConvocatoriasPublicas />} />
        <Route path="asistente" element={<Asistente />} />
        <Route path="ingresar" element={<Ingreso />} />
        <Route path="registro" element={<Registro />} />
        <Route path="recuperar" element={<Recuperar />} />
      </Route>

      <Route element={<Protegida espacio="personal" />}>
        <Route path="app" element={<Maquetacion menu={MENU_PERSONAL} rutaPerfil="/app/perfil" conBuscador rutaNotificacion={(n) => (n.tramite_id ? `/app/tramites/${n.tramite_id}` : '/app/notificaciones')} />}>
          <Route index element={<Navigate to="panel" replace />} />
          <Route path="panel" element={P(['panel.ver'], <Panel />)} />
          <Route path="bandeja" element={P(['tramites.ver'], <Bandeja />)} />
          <Route path="tramites" element={P(['tramites.ver'], <Tramites />)} />
          <Route path="tramites/nuevo" element={P(['tramites.crear'], <TramiteNuevo />)} />
          <Route path="tramites/:id" element={P(['tramites.ver'], <TramiteDetalle />)} />
          <Route path="ciudadanos" element={P(['ciudadanos.ver'], <Ciudadanos />)} />
          <Route path="ciudadanos/:id" element={P(['ciudadanos.ver'], <CiudadanoDetalle />)} />
          <Route path="documentos" element={P(['documentos.ver'], <Documentos />)} />
          <Route path="documentos/:id" element={P(['documentos.ver'], <DocumentoDetalle />)} />
          <Route path="predicciones" element={P(['predicciones.ver'], <Predicciones />)} />
          <Route path="areas" element={P(['areas.ver'], <Areas />)} />
          <Route path="seleccion" element={P(['convocatorias.ver'], <Seleccion />)} />
          <Route path="seleccion/convocatorias/:id" element={P(['convocatorias.ver'], <ResultadosConvocatoria />)} />
          <Route path="seleccion/postulaciones/:id" element={P(['convocatorias.ver'], <PostulacionDetalle />)} />
          <Route path="convocatorias" element={P(['convocatorias.ver'], <Convocatorias />)} />
          <Route path="convocatorias/:id" element={P(['convocatorias.ver'], <ConvocatoriaDetalle />)} />
          <Route path="postulantes" element={P(['postulantes.ver'], <Postulantes />)} />
          <Route path="postulantes/:id" element={P(['postulantes.ver'], <PostulanteDetalle />)} />
          <Route path="notificaciones" element={<Notificaciones />} />
          <Route path="reportes" element={P(['reportes.ver'], <Reportes />)} />
          <Route path="auditoria" element={P(['auditoria.ver'], <Auditoria />)} />
          <Route path="configuracion" element={<Configuracion />} />
          <Route path="perfil" element={<Perfil />} />
        </Route>
      </Route>

      <Route element={<Protegida espacio="ciudadano" />}>
        <Route path="portal" element={<Maquetacion menu={MENU_CIUDADANO} rutaPerfil="/portal/perfil" conBuscador={false} rutaNotificacion={(n) => (n.tramite_id ? `/portal/tramites/${n.tramite_id}` : '/portal')} marca="Portal ciudadano" />}>
          <Route index element={<MisTramites />} />
          <Route path="nuevo" element={<NuevoTramitePortal />} />
          <Route path="tramites/:id" element={<DetalleTramitePortal />} />
          <Route path="notificaciones" element={<Notificaciones enPortal />} />
          <Route path="perfil" element={<><PerfilCiudadano /><Perfil /></>} />
          <Route path="transparencia" element={<Transparencia />} />
          <Route path="ayuda" element={<Asistente />} />
        </Route>
      </Route>

      <Route element={<Protegida espacio="postulante" />}>
        <Route path="postulante" element={<Maquetacion menu={MENU_POSTULANTE} rutaPerfil="/postulante/perfil" conBuscador={false} rutaNotificacion={() => '/postulante'} marca="Portal del postulante" />}>
          <Route index element={<MisPostulaciones />} />
          <Route path="convocatorias" element={<ConvocatoriasPostulante />} />
          <Route path="perfil" element={<Perfil />} />
        </Route>
      </Route>
      <Route path="*" element={<PaginaNoEncontrada />} />
    </Routes>
  );
}
