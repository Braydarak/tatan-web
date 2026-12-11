"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  flushAnalytics,
  isTrackablePath,
  trackClick,
  trackPageview,
} from "@/lib/analytics";

/**
 * Montado una vez en el layout público. Registra:
 *  - una vista de página en cada cambio de ruta
 *  - los clics en botones/enlaces (a dónde presionó la gente)
 * No trackea el CRM ni el login (isTrackablePath).
 *
 * Para marcar manualmente un elemento con una etiqueta clara, agregá
 * `data-track="Agregar al carrito"` en el botón/enlace.
 */

function labelForClick(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;

  // Elemento accionable más cercano, o uno con data-track explícito.
  const el =
    target.closest<HTMLElement>("[data-track]") ??
    target.closest<HTMLElement>(
      "a, button, [role='button'], input[type='submit'], input[type='button']",
    );
  if (!el) return null;

  const explicit = el.getAttribute("data-track");
  if (explicit && explicit.trim()) return explicit.trim();

  const aria = el.getAttribute("aria-label");
  if (aria && aria.trim()) return aria.trim();

  const title = el.getAttribute("title");
  if (title && title.trim()) return title.trim();

  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  if (text) return text.slice(0, 80);

  if (el instanceof HTMLAnchorElement && el.getAttribute("href")) {
    return `enlace ${el.getAttribute("href")}`;
  }
  return el.tagName.toLowerCase();
}

function metaForClick(target: EventTarget | null): Record<string, unknown> | undefined {
  if (!(target instanceof Element)) return undefined;
  const a = target.closest("a");
  if (a instanceof HTMLAnchorElement && a.getAttribute("href")) {
    return { href: a.getAttribute("href") };
  }
  return undefined;
}

export default function AnalyticsTracker() {
  const pathname = usePathname();

  // Vista de página en cada cambio de ruta (salvo CRM/login).
  React.useEffect(() => {
    if (!pathname || !isTrackablePath(pathname)) return;
    trackPageview();
  }, [pathname]);

  // Captura global de clics.
  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const onClick = (e: MouseEvent) => {
      if (!isTrackablePath(window.location.pathname)) return;
      const label = labelForClick(e.target);
      if (label) trackClick(label, metaForClick(e.target));
    };

    const onHide = () => flushAnalytics();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushAnalytics();
    };

    // capture: registra aunque el handler del elemento llame stopPropagation.
    document.addEventListener("click", onClick, { capture: true });
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
