"use client";

import { useState } from "react";

// input de archivo que muestra claro qué se eligió (el nativo corta el nombre en espacios chicos)
export function InputArchivo({ name, accept, required }: { name: string; accept?: string; required?: boolean }) {
  const [elegido, setElegido] = useState<string | null>(null);
  return (
    <label className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2">
      <span className="whitespace-nowrap rounded-lg bg-blush-100 px-3 py-1.5 text-sm font-medium text-rose-deep">
        {elegido ? "Cambiar archivo" : "Elegir archivo"}
      </span>
      <span className={`min-w-0 truncate text-sm ${elegido ? "font-medium text-emerald-700" : "text-soft"}`}>
        {elegido ? `✓ ${elegido}` : "ninguno elegido"}
      </span>
      <input
        type="file"
        name={name}
        accept={accept}
        required={required}
        className="sr-only"
        onChange={(e) => setElegido(e.target.files?.[0]?.name ?? null)}
      />
    </label>
  );
}
