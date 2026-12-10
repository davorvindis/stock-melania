"use client";

import { useEffect, useState, type ReactNode } from "react";

// bloque que se minimiza / maximiza tocando el título; recuerda la elección en este dispositivo
export function Plegable({ id, titulo, children, abiertoPorDefecto = false }: { id: string; titulo: ReactNode; children: ReactNode; abiertoPorDefecto?: boolean }) {
  const clave = `plegable:${id}`;
  const [abierto, setAbierto] = useState(abiertoPorDefecto);
  useEffect(() => {
    const v = localStorage.getItem(clave);
    if (v !== null) setAbierto(v === "1");
  }, [clave]);
  const cambiar = () => {
    setAbierto((a) => {
      localStorage.setItem(clave, a ? "0" : "1");
      return !a;
    });
  };
  return (
    <div>
      <button type="button" onClick={cambiar} aria-expanded={abierto} className="flex w-full items-start justify-between gap-3 text-left">
        <div className="min-w-0 flex-1">{titulo}</div>
        <span className="shrink-0 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-soft hover:border-blush hover:text-ink">
          {abierto ? "Minimizar ▲" : "Ver detalle ▼"}
        </span>
      </button>
      {abierto && <div className="mt-2">{children}</div>}
    </div>
  );
}
