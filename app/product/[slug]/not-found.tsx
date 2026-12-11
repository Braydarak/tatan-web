"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import LoadingProducto from "./loading";

/**
 * La web es un export estático: solo los productos que existían en el último
 * build tienen su página /product/<slug>. Un producto cargado en el CRM
 * después (dynamicParams = false) cae acá como 404 al navegar dentro de la
 * web. En vez de mostrar 404, lo mandamos al fallback /producto?s=<slug>,
 * que resuelve el producto en vivo desde la API (lib/live-data.ts).
 *
 * (En una carga directa por URL, public/.htaccess ya hace esta misma
 * redirección del lado del servidor; esto cubre la navegación interna.)
 */
export default function ProductNotFound() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const slug = decodeURIComponent(
      (pathname ?? "").split("/").filter(Boolean).pop() ?? "",
    );
    // Evita bucle: solo redirige si hay un slug real (no la propia ruta base).
    if (slug && slug !== "product") {
      router.replace(`/producto?s=${encodeURIComponent(slug)}`);
    }
  }, [pathname, router]);

  return <LoadingProducto />;
}
