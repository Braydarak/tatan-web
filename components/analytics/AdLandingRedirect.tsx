"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Si el visitante aterriza en la HOME llegando desde Facebook/Instagram
 * (publicidad o link), lo mandamos directo a /productos para que no se pierda
 * en la portada. Se detecta por:
 *   - fbclid / igshid (parámetros que agregan Facebook/Instagram)
 *   - utm_source = facebook / instagram (si lo seteás en la campaña)
 *   - el referrer (de dónde viene)
 *
 * Solo pasa UNA vez por sesión (si después vuelven a la home a propósito,
 * no se los fuerza). No afecta a Google ni a otras fuentes, ni a la navegación
 * interna. Se conservan los parámetros (?fbclid=…/utm…) para la analítica.
 */

const ONCE_KEY = "tatan:ad-redirected";
const DEST = "/productos";

function llegaDeRedSocial(): boolean {
  if (typeof window === "undefined") return false;
  const sp = new URLSearchParams(window.location.search);

  if (sp.has("fbclid") || sp.has("igshid")) return true;

  const utm = (sp.get("utm_source") ?? "").toLowerCase();
  if (/facebook|instagram|\bfb\b|\big\b/.test(utm)) return true;

  const ref = (document.referrer ?? "").toLowerCase();
  if (/(^|\.)(facebook|instagram)\.com|fb\.(com|me)|l\.facebook|m\.facebook/.test(ref)) {
    return true;
  }
  return false;
}

export default function AdLandingRedirect() {
  const router = useRouter();

  useEffect(() => {
    try {
      // Solo cuando la landing es la home.
      if (window.location.pathname !== "/") return;
      // Una sola vez por sesión.
      if (sessionStorage.getItem(ONCE_KEY)) return;
      if (!llegaDeRedSocial()) return;

      sessionStorage.setItem(ONCE_KEY, "1");
      // Conserva la query (fbclid/utm…) para no perder el origen en la analítica.
      router.replace(`${DEST}${window.location.search}`);
    } catch {
      /* noop */
    }
  }, [router]);

  return null;
}
