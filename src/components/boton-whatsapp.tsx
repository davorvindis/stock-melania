"use client";

import { useState } from "react";

// Abre el chat de la clienta con el mensaje ya escrito: en la compu va directo a WhatsApp Web
// (los chicos lo tienen abierto con el número del Store); en el celular abre la app.
// Siempre se puede copiar el mensaje: si el pedido no trae teléfono o la clienta escribe desde otro número.
export function BotonWhatsApp({ telefono, texto }: { telefono: string | null; texto: string }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const abrir = () => {
    if (!telefono) return;
    const t = encodeURIComponent(texto);
    const celular = window.matchMedia("(pointer: coarse)").matches;
    const url = celular ? `https://wa.me/${telefono}?text=${t}` : `https://web.whatsapp.com/send?phone=${telefono}&text=${t}`;
    window.open(url, "whatsapp");
    setAbierto(true);
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // sin permiso de portapapeles: se selecciona el texto para copiarlo a mano
      window.prompt("Copiá el mensaje:", texto);
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };
  return (
    <div className="flex flex-col items-start gap-1">
      {!telefono && (
        <span className="rounded-md bg-white px-2 py-1 text-xs font-medium text-amber-900">
          No encontré el teléfono de la clienta en el pedido. Copiá el mensaje y pegalo en su chat de WhatsApp.
        </span>
      )}
      <div className="flex flex-wrap gap-2">
        {telefono && (
          <button type="button" onClick={abrir} className="rounded-lg bg-[#1f8a4c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18703d]">
            Avisar por WhatsApp
          </button>
        )}
        <button
          type="button"
          onClick={copiar}
          className={
            telefono
              ? "rounded-lg border border-[#1f8a4c] bg-white px-3 py-2 text-sm font-medium text-[#1f8a4c] hover:bg-emerald-50"
              : "rounded-lg bg-[#1f8a4c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18703d]"
          }
        >
          {copiado ? "¡Copiado!" : "Copiar mensaje"}
        </button>
      </div>
      {telefono && !abierto && <span className="text-xs text-soft">Si la clienta te escribe desde otro número, usá Copiar mensaje y pegalo en ese chat.</span>}
      {(abierto || copiado) && <span className="text-xs font-medium text-emerald-900">Cuando lo mandes, tocá <b>Avisé a la clienta</b> para que quede registrado.</span>}
    </div>
  );
}
