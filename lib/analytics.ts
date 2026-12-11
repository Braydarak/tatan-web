/**
 * ============================================================
 *  TATAN — Analítica propia (cliente).
 * ============================================================
 *
 *  Envía eventos anónimos a php-api/track.php:
 *   - pageview: al cargar / cambiar de ruta
 *   - click:    botones/enlaces (a dónde presionaron)
 *   - event:    acciones de negocio (agregar al carrito, checkout, compra…)
 *
 *  Sin PII: solo un id anónimo en localStorage y uno de sesión. No usa cookies.
 *  Los eventos se agrupan y se mandan con `sendBeacon` (no bloquea la navegación).
 */

import { apiBaseUrl, getSessionToken } from "./tatan-api";

const VISITOR_KEY = "tatan:aid"; // id anónimo persistente
const SESSION_KEY = "tatan:asid"; // id de sesión (sessionStorage)

type EventType = "pageview" | "click" | "event";

type TrackedEvent = {
  type: EventType;
  name?: string;
  path: string;
  referrer?: string;
  meta?: Record<string, unknown>;
};

function uuid(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = uuid();
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "anon";
  }
}

function getSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = uuid();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "anon";
  }
}

/** Rutas del admin/login: nunca se trackean. */
export function isTrackablePath(path: string): boolean {
  return !/^\/(crm|login)(\/|$|#)/.test(path);
}

let queue: TrackedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function endpoint(): string {
  return `${apiBaseUrl()}/track.php`;
}

function sendNow(): void {
  if (typeof window === "undefined" || queue.length === 0) return;
  const events = queue;
  queue = [];
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }

  const payload = JSON.stringify({
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
    events,
  });

  try {
    // sendBeacon no bloquea la navegación y sobrevive al cierre de pestaña.
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      const ok = navigator.sendBeacon(endpoint(), blob);
      if (ok) return;
    }
  } catch {
    /* cae al fetch */
  }

  // Respaldo: fetch con keepalive (no credenciales: endpoint público).
  try {
    void fetch(endpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      credentials: "omit",
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    sendNow();
  }, 1200);
}

/** Un navegador con sesión de CRM activa es el admin: no cuenta sus visitas. */
function isAdminBrowser(): boolean {
  return Boolean(getSessionToken());
}

function enqueue(ev: TrackedEvent): void {
  if (typeof window === "undefined") return;
  if (isAdminBrowser()) return;
  if (!isTrackablePath(ev.path)) return;
  queue.push(ev);
  // Los pageviews se mandan enseguida; el resto se agrupa un poco.
  if (ev.type === "pageview" || queue.length >= 12) sendNow();
  else scheduleFlush();
}

function currentPath(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname + window.location.search;
}

/** Vista de página. */
export function trackPageview(path?: string): void {
  const p = path ?? currentPath();
  enqueue({
    type: "pageview",
    path: p,
    referrer:
      typeof document !== "undefined" && document.referrer
        ? document.referrer
        : undefined,
  });
}

/** Clic en un elemento (a dónde presionaron). */
export function trackClick(name: string, meta?: Record<string, unknown>): void {
  const clean = name.trim().slice(0, 160);
  if (!clean) return;
  enqueue({ type: "click", name: clean, path: currentPath(), meta });
}

/** Evento de negocio (add_to_cart, begin_checkout, purchase, contact…). */
export function trackEvent(
  name: string,
  meta?: Record<string, unknown>,
): void {
  const clean = name.trim().slice(0, 160);
  if (!clean) return;
  enqueue({ type: "event", name: clean, path: currentPath(), meta });
}

/** Fuerza el envío de lo pendiente (al ocultar/cerrar la pestaña). */
export function flushAnalytics(): void {
  sendNow();
}
