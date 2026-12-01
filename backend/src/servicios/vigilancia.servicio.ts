import { consultar, consultarUno } from '../configuracion/base_datos';
import { notificarTramite } from './notificaciones.servicio';

/**
 * Revisa los trámites abiertos y notifica los que están por vencer o ya vencieron.
 * Evita duplicar avisos: no repite el mismo evento para el mismo trámite en 24 horas.
 */
export async function ejecutarVigilancia() {
  const diasAlerta = Number((await consultarUno<{ valor: string }>("SELECT valor FROM configuracion WHERE clave = 'plazos.dias_alerta_vencimiento'"))?.valor ?? 3);
  const candidatos = await consultar<any>(
    `SELECT t.id, t.codigo, DATEDIFF(t.fecha_limite, UTC_DATE()) AS dias_restantes
       FROM tramites t
      WHERE t.estado NOT IN ('finalizado') AND t.anulado = 0 AND t.es_sintetico = 0
        AND DATEDIFF(t.fecha_limite, UTC_DATE()) <= ?`,
    [diasAlerta],
  );
  let porVencer = 0;
  let retrasados = 0;
  for (const t of candidatos) {
    const evento = t.dias_restantes < 0 ? 'tramite_retrasado' : 'tramite_por_vencer';
    const yaAvisado = await consultarUno(
      'SELECT id FROM notificaciones WHERE tramite_id = ? AND evento = ? AND creado_en > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 24 HOUR) LIMIT 1',
      [t.id, evento],
    );
    if (yaAvisado) continue;
    if (evento === 'tramite_retrasado') {
      retrasados++;
      await notificarTramite(t.id, { evento, titulo: `${t.codigo}: trámite retrasado`, mensaje: `El trámite ${t.codigo} superó su plazo hace ${Math.abs(t.dias_restantes)} día(s).` });
    } else {
      porVencer++;
      await notificarTramite(t.id, { evento, titulo: `${t.codigo}: próximo a vencer`, mensaje: `El trámite ${t.codigo} vence en ${t.dias_restantes} día(s).` });
    }
  }
  return { revisados: candidatos.length, avisos_por_vencer: porVencer, avisos_retrasados: retrasados };
}
