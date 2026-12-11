-- ============================================================
--  Analítica propia de la web (visitas, páginas, clics, eventos)
--  Se consume desde el CRM → Estadísticas.
--  El endpoint track.php también crea esta tabla si no existe
--  (ensure_analytics_table), así que esta migración es opcional
--  pero recomendada para dejarla explícita en el esquema.
-- ============================================================

CREATE TABLE IF NOT EXISTS analytics_events (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Identificador anónimo persistente del navegador (localStorage).
  visitor_id  CHAR(36) NOT NULL,
  -- Identificador de la sesión de navegación (sessionStorage).
  session_id  CHAR(36) NOT NULL,
  -- Tipo de evento: vista de página, clic o evento de negocio.
  type        ENUM('pageview','click','event') NOT NULL,
  -- Nombre del clic (etiqueta del botón/enlace) o del evento de negocio.
  name        VARCHAR(160) NULL,
  -- Ruta de la página donde ocurrió (sin querystring sensible).
  path        VARCHAR(512) NOT NULL,
  -- Referrer (de dónde llegó), solo el host/página.
  referrer    VARCHAR(512) NULL,
  -- Datos extra del evento (producto, valor, etc.) en JSON.
  meta        JSON NULL,
  -- User-Agent recortado (para distinguir mobile/desktop).
  ua          VARCHAR(255) NULL,
  -- IP hasheada (privacidad: no se guarda la IP real).
  ip_hash     CHAR(64) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_created (created_at),
  KEY idx_type_created (type, created_at),
  KEY idx_visitor (visitor_id),
  KEY idx_session (session_id),
  KEY idx_name (name),
  KEY idx_path (path(191))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
