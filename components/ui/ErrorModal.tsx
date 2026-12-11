"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import CustomButton from "@/components/ui/CustomButton";

export type ErrorModalProps = {
  /** Mensaje a mostrar; `null` cierra el modal. */
  message: string | null;
  title?: string;
  onClose: () => void;
};

/** Modal de error para el CRM: explica por qué no se pudo guardar. */
export default function ErrorModal({
  message,
  title = "No se pudo guardar",
  onClose,
}: ErrorModalProps) {
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (message === null) return;
    buttonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [message, onClose]);

  if (message === null) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="error-modal-title"
        className="w-full max-w-sm rounded-2xl border border-black/5 bg-[#FEFDF8] p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-50">
          <AlertTriangle className="h-8 w-8 text-rose-600" />
        </div>
        <h2
          id="error-modal-title"
          className="text-lg font-bold tracking-tight text-zinc-900"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">{message}</p>
        <CustomButton ref={buttonRef} className="mt-6 w-full" onClick={onClose}>
          Entendido
        </CustomButton>
      </div>
    </div>
  );
}
