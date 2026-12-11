<?php
/**
 * GET /api/analytics.php?range=30   → agregados de analítica (requiere CRM)
 *
 *   range = cantidad de días hacia atrás (1..365, por defecto 30).
 *
 *   Devuelve { ok:true, data: {
 *     range, since,
 *     summary:   { visitors, visits, pageviews, clicks, events },
 *     byDay:     [ { date, visitors, visits, pageviews } ],
 *     topPages:  [ { path, views } ],
 *     topClicks: [ { name, count } ],
 *     topReferrers: [ { referrer, visits } ],
 *     events:    [ { name, count } ]     // eventos de negocio (funnel)
 *   } }
 */
declare(strict_types=1);
require __DIR__ . '/config.php';

require_crm_auth();

if (method() !== 'GET') {
    send_json(['ok' => false, 'error' => 'METHOD_NOT_ALLOWED'], 405);
}

/** Si la tabla aún no existe (nunca se trackeó nada), devolvemos vacío. */
function analytics_table_exists(): bool
{
    try {
        return (bool) pdo()->query("SHOW TABLES LIKE 'analytics_events'")->fetch();
    } catch (Throwable $e) {
        return false;
    }
}

/** Hosts del propio sitio: no son "de dónde llegaron", son navegación interna. */
const OWN_HOSTS = ['tatankids.com.ar', 'www.tatankids.com.ar', 'localhost'];

/** Ruta → nombre legible de página, agrupando rutas dinámicas y sin querystring. */
function friendly_page(string $path): string
{
    // Saca querystring / hash y la barra final.
    $p = explode('?', $path, 2)[0];
    $p = explode('#', $p, 2)[0];
    $p = rtrim($p, '/');
    if ($p === '') return 'Inicio';

    $pretty = static fn(string $s): string => ucfirst(str_replace('-', ' ', $s));
    $seg = explode('/', ltrim($p, '/'));

    switch ($seg[0]) {
        case 'productos':
            return isset($seg[1]) ? 'Categoría: ' . $pretty($seg[1]) : 'Productos (catálogo)';
        case 'producto':
        case 'product':
            return isset($seg[1]) ? 'Producto: ' . $pretty($seg[1]) : 'Producto';
        case 'cart':
            return 'Carrito';
        case 'checkout':
            return isset($seg[1]) ? 'Checkout · ' . $pretty($seg[1]) : 'Checkout';
        case 'contacto':
            return 'Contacto';
        case 'envios':
            return 'Envíos';
        case 'ofertas':
            return 'Ofertas';
        case 'ninos':
        case 'ninios':
            return 'Niños';
        case 'legal':
            return isset($seg[1]) ? 'Legal: ' . $pretty($seg[1]) : 'Legal';
        default:
            return $p;
    }
}

/** URL de referencia → fuente legible (Facebook, Instagram…) o null si es interna/invalida. */
function referrer_source(string $ref): ?string
{
    $host = strtolower((string) parse_url($ref, PHP_URL_HOST));
    if ($host === '') return null;
    if (in_array($host, OWN_HOSTS, true)) return null; // navegación interna
    // Normaliza subdominios (m., l., lm., www., business.)
    $h = preg_replace('/^(www|m|l|lm|business|es-la|es)\./', '', $host) ?? $host;

    if (str_contains($h, 'facebook') || $h === 'fb.com' || $h === 'fb.me') return 'Facebook';
    if (str_contains($h, 'instagram')) return 'Instagram';
    if (str_contains($h, 'whatsapp') || $h === 'wa.me') return 'WhatsApp';
    if (str_contains($h, 'google.')) return 'Google';
    if (str_contains($h, 'bing.')) return 'Bing';
    if ($h === 't.co' || str_contains($h, 'twitter') || $h === 'x.com') return 'X (Twitter)';
    if (str_contains($h, 'tiktok')) return 'TikTok';
    if (str_contains($h, 'youtube') || $h === 'youtu.be') return 'YouTube';
    if (str_contains($h, 'linkedin') || $h === 'lnkd.in') return 'LinkedIn';
    if (str_contains($h, 'pinterest')) return 'Pinterest';

    return $h; // cualquier otro: el dominio tal cual
}

$range = (int) (input('range', 30));
if ($range < 1) $range = 1;
if ($range > 365) $range = 365;

$empty = [
    'range'        => $range,
    'since'        => date('Y-m-d', strtotime("-{$range} days")),
    'summary'      => ['visitors' => 0, 'visits' => 0, 'pageviews' => 0, 'clicks' => 0, 'events' => 0],
    'byDay'        => [],
    'topPages'     => [],
    'topClicks'    => [],
    'topReferrers' => [],
    'events'       => [],
    'behavior'     => ['returningVisitors' => 0, 'bounceSessions' => 0],
];

if (!analytics_table_exists()) {
    send_json(['ok' => true, 'data' => $empty]);
}

$db = pdo();
// Ventana: desde medianoche de hace `range` días hasta ahora.
$since = date('Y-m-d 00:00:00', strtotime("-" . ($range - 1) . " days"));
$bind = [
    ':since' => $since,
    ':botre' => 'bot|crawl|spider|slurp|headless|preview|fetch|monitor|lighthouse|pingdom|gtmetrix|facebookexternalhit|whatsapp|telegram|embedly|python-requests|curl|wget|axios|node-fetch|go-http',
];

/* ---------- Resumen ---------- */
$summaryRow = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT
            COUNT(DISTINCT visitor_id) AS visitors,
            COUNT(DISTINCT session_id) AS visits,
            SUM(type = 'pageview')     AS pageviews,
            SUM(type = 'click')        AS clicks,
            SUM(type = 'event')        AS events
         FROM analytics_events
         WHERE created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)"
    );
    $st->execute($bind);
    return $st->fetch() ?: [];
})();

$summary = [
    'visitors'  => (int) ($summaryRow['visitors'] ?? 0),
    'visits'    => (int) ($summaryRow['visits'] ?? 0),
    'pageviews' => (int) ($summaryRow['pageviews'] ?? 0),
    'clicks'    => (int) ($summaryRow['clicks'] ?? 0),
    'events'    => (int) ($summaryRow['events'] ?? 0),
];

/* ---------- Por día ---------- */
$byDay = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT
            DATE(created_at)           AS date,
            COUNT(DISTINCT visitor_id) AS visitors,
            COUNT(DISTINCT session_id) AS visits,
            SUM(type = 'pageview')     AS pageviews
         FROM analytics_events
         WHERE created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
         GROUP BY DATE(created_at)
         ORDER BY DATE(created_at) ASC"
    );
    $st->execute($bind);
    $out = [];
    foreach ($st->fetchAll() as $r) {
        $out[] = [
            'date'      => (string) $r['date'],
            'visitors'  => (int) $r['visitors'],
            'visits'    => (int) $r['visits'],
            'pageviews' => (int) $r['pageviews'],
        ];
    }
    return $out;
})();

/* ---------- Top páginas (agrupadas por nombre legible) ---------- */
$topPages = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT path, COUNT(*) AS views
         FROM analytics_events
         WHERE type = 'pageview' AND created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
         GROUP BY path"
    );
    $st->execute($bind);
    $byName = [];
    foreach ($st->fetchAll() as $r) {
        $name = friendly_page((string) $r['path']);
        $byName[$name] = ($byName[$name] ?? 0) + (int) $r['views'];
    }
    arsort($byName);
    $out = [];
    foreach (array_slice($byName, 0, 15, true) as $name => $views) {
        $out[] = ['path' => $name, 'views' => $views];
    }
    return $out;
})();

/* ---------- Top clics ---------- */
$topClicks = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT name, COUNT(*) AS count
         FROM analytics_events
         WHERE type = 'click' AND name IS NOT NULL AND name <> '' AND created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
         GROUP BY name
         ORDER BY count DESC
         LIMIT 20"
    );
    $st->execute($bind);
    $out = [];
    foreach ($st->fetchAll() as $r) {
        $out[] = ['name' => (string) $r['name'], 'count' => (int) $r['count']];
    }
    return $out;
})();

/* ---------- Top referrers ---------- */
$topReferrers = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT referrer, COUNT(DISTINCT session_id) AS visits
         FROM analytics_events
         WHERE referrer IS NOT NULL AND referrer <> '' AND created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
         GROUP BY referrer"
    );
    $st->execute($bind);
    $bySource = [];
    foreach ($st->fetchAll() as $r) {
        $source = referrer_source((string) $r['referrer']);
        if ($source === null) continue; // interno / inválido: no es "de dónde llegaron"
        $bySource[$source] = ($bySource[$source] ?? 0) + (int) $r['visits'];
    }
    arsort($bySource);
    $out = [];
    foreach (array_slice($bySource, 0, 12, true) as $source => $visits) {
        $out[] = ['referrer' => $source, 'visits' => $visits];
    }
    return $out;
})();

/* ---------- Eventos de negocio (funnel) ---------- */
$events = (function () use ($db, $bind) {
    $st = $db->prepare(
        "SELECT name, COUNT(*) AS count
         FROM analytics_events
         WHERE type = 'event' AND name IS NOT NULL AND name <> '' AND created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
         GROUP BY name
         ORDER BY count DESC
         LIMIT 30"
    );
    $st->execute($bind);
    $out = [];
    foreach ($st->fetchAll() as $r) {
        $out[] = ['name' => (string) $r['name'], 'count' => (int) $r['count']];
    }
    return $out;
})();

/* ---------- Comportamiento / calidad del tráfico ---------- */
$behavior = (function () use ($db, $bind) {
    // Visitantes recurrentes: con más de una sesión en el período.
    $st = $db->prepare(
        "SELECT COUNT(*) FROM (
            SELECT visitor_id
            FROM analytics_events
            WHERE created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
            GROUP BY visitor_id
            HAVING COUNT(DISTINCT session_id) > 1
         ) t"
    );
    $st->execute($bind);
    $returning = (int) $st->fetchColumn();

    // Visitas de una sola página (rebote): sesiones con exactamente 1 pageview.
    $st = $db->prepare(
        "SELECT COUNT(*) FROM (
            SELECT session_id
            FROM analytics_events
            WHERE created_at >= :since AND (ua IS NULL OR ua NOT REGEXP :botre)
            GROUP BY session_id
            HAVING SUM(type = 'pageview') = 1
         ) t"
    );
    $st->execute($bind);
    $bounce = (int) $st->fetchColumn();

    return ['returningVisitors' => $returning, 'bounceSessions' => $bounce];
})();

send_json(['ok' => true, 'data' => [
    'range'        => $range,
    'since'        => date('Y-m-d', strtotime($since)),
    'summary'      => $summary,
    'byDay'        => $byDay,
    'topPages'     => $topPages,
    'topClicks'    => $topClicks,
    'topReferrers' => $topReferrers,
    'events'       => $events,
    'behavior'     => $behavior,
]]);
