-- Migración 002: índices adicionales para reportes y panel
CREATE INDEX idx_tram_finalizacion ON tramites (fecha_finalizacion);
CREATE INDEX idx_not_estado ON notificaciones (estado_envio);
