<?php
/**
 * POST /api/track.php
 *
 *   Recibe eventos de analítica desde la web pública (sin sesión).
 *   Body JSON:
 *     {
 *       "visitorId": "uuid",         // anónimo, persistente (localStorage)
 *       "sessionId": "uuid",         // de la sesión de navegación
 *       "events": [
 *         { "type":"pageview", "path":"/productos", "referrer":"https://..." },
 *         { "type":"click", "name":"Agregar al carrito", "path":"/product/x" },
 *         { "type":"event", "name":"add_to_cart", "path":"/product/x",
 *           "meta": { "productId":"b-001", "value": 12990 } }
 *       ]
 *     }
 *
 *   Devuelve { ok:true, stored:N }. Público y tolerante: nunca rompe la web.
 */
declare(strict_types=1);
require __DIR__ . '/config.php';

if (method() !== 'POST') {
    send_json(['ok' => false, 'error' => 'METHOD_NOT_ALLOWED'], 405);
}

/** Crea la tabla si no existe (idempotente): la web funciona sin correr la migración a mano. */
function ensure_analytics_table(): void
{
    static $done = false;
    if ($done) return;
    pdo()->exec(
        "CREATE TABLE IF NOT EXISTS analytics_events (
            id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            visitor_id  CHAR(36) NOT NULL,
            session_id  CHAR(36) NOT NULL,
            type        ENUM('pageview','click','event') NOT NULL,
            name        VARCHAR(160) NULL,
            path        VARCHAR(512) NOT NULL,
            referrer    VARCHAR(512) NULL,
            meta        JSON NULL,
            ua          VARCHAR(255) NULL,
            ip_hash     CHAR(64) NULL,
            created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_created (created_at),
            KEY idx_type_created (type, created_at),
            KEY idx_visitor (visitor_id),
            KEY idx_session (session_id),
            KEY idx_name (name),
            KEY idx_path (path(191))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
    $done = true;
}

function clip(?string $v, int $max): ?string
{
    if ($v === null) return null;
    $v = trim($v);
    if ($v === '') return null;
    if (function_exists('mb_substr')) return mb_substr($v, 0, $max);
    return substr($v, 0, $max);
}

/** UUID válido (acepta el "visitor"/"session" del cliente); si no, se descarta la fila. */
function valid_uuid(?string $v): ?string
{
    if (!is_string($v)) return null;
    $v = trim($v);
    return preg_match('/^[a-zA-Z0-9-]{8,36}$/', $v) ? $v : null;
}

$data = read_json_body();
$visitorId = valid_uuid($data['visitorId'] ?? null);
$sessionId = valid_uuid($data['sessionId'] ?? null);
$events = $data['events'] ?? null;

if (!$visitorId || !$sessionId || !is_array($events)) {
    // Tolerante: no rompemos la web por datos malos.
    send_json(['ok' => true, 'stored' => 0]);
}

// Tope defensivo de eventos por request.
$events = array_slice($events, 0, 40);

$ua = clip($_SERVER['HTTP_USER_AGENT'] ?? null, 255);

// Filtro de bots/crawlers: no ensucian las estadísticas de personas reales.
if ($ua === null || preg_match('/bot|crawl|spider|slurp|headless|preview|fetch|monitor|lighthouse|pingdom|gtmetrix|facebookexternalhit|whatsapp|telegram|embedly|python-requests|curl|wget|axios|node-fetch|go-http/i', $ua)) {
    send_json(['ok' => true, 'stored' => 0]);
}

$ip = $_SERVER['HTTP_CF_CONNECTING_IP']
    ?? $_SERVER['HTTP_X_FORWARDED_FOR']
    ?? $_SERVER['REMOTE_ADDR']
    ?? '';
$ip = trim(explode(',', (string)$ip)[0]);
// IP hasheada con sal diaria: permite "únicos del día" sin guardar la IP real.
$ipHash = $ip !== '' ? hash('sha256', $ip . '|tatan|' . date('Y-m-d')) : null;

ensure_analytics_table();

$stmt = pdo()->prepare(
    "INSERT INTO analytics_events
        (visitor_id, session_id, type, name, path, referrer, meta, ua, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
);

$allowedTypes = ['pageview', 'click', 'event'];
$stored = 0;

foreach ($events as $ev) {
    if (!is_array($ev)) continue;
    $type = is_string($ev['type'] ?? null) ? $ev['type'] : '';
    if (!in_array($type, $allowedTypes, true)) continue;

    $path = clip(is_string($ev['path'] ?? null) ? $ev['path'] : '/', 512) ?? '/';
    $name = clip(is_string($ev['name'] ?? null) ? $ev['name'] : null, 160);
    $referrer = clip(is_string($ev['referrer'] ?? null) ? $ev['referrer'] : null, 512);

    $meta = null;
    if (isset($ev['meta']) && is_array($ev['meta'])) {
        $json = json_encode($ev['meta'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (is_string($json) && strlen($json) <= 4000) $meta = $json;
    }

    try {
        $stmt->execute([$visitorId, $sessionId, $type, $name, $path, $referrer, $meta, $ua, $ipHash]);
        $stored++;
    } catch (Throwable $e) {
        // Ignorar filas con problemas: la analítica nunca debe romper la web.
    }
}

send_json(['ok' => true, 'stored' => $stored]);
