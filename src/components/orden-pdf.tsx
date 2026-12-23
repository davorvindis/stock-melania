"use client";

import { useState, useSyncExternalStore } from "react";
import { BotonPdf } from "@/components/boton-pdf";
import { input, label } from "@/components/ui";

// direcciones de entrega ya usadas en este equipo, para elegirlas la próxima vez sin escribirlas
const CLAVE = "oc-direcciones";
const avisar = new Set<() => void>();
const suscribir = (f: () => void) => {
  avisar.add(f);
  return () => void avisar.delete(f);
};
const leer = () => {
  try {
    return localStorage.getItem(CLAVE) ?? "[]";
  } catch {
    return "[]";
  }
};
function lista(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function recordar(direccion: string) {
  const d = direccion.trim();
  if (!d) return;
  try {
    localStorage.setItem(CLAVE, JSON.stringify([d, ...lista(leer()).filter((x) => x !== d)].slice(0, 10)));
    avisar.forEach((f) => f());
  } catch {
    // sin almacenamiento (navegación privada): solo no se recuerda
  }
}

// opciones y descarga del PDF de la orden de compra para el proveedor
export function OrdenPdf({ id, nombre, notas, sinPrecio }: { id: string; nombre: string; notas: string | null; sinPrecio: number }) {
  const [precios, setPrecios] = useState(false);
  const [entrega, setEntrega] = useState("");
  const [obs, setObs] = useState("");
  const usadas = lista(useSyncExternalStore(suscribir, leer, () => "[]"));
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={precios} onChange={(e) => setPrecios(e.target.checked)} className="h-4 w-4 accent-rose-deep" />
        Incluir precios
      </label>
      {precios && sinPrecio > 0 && (
        <p className="text-xs text-amber-800">
          {sinPrecio} ítem(s) no tienen costo cargado: van a salir como &quot;a confirmar&quot; y sin total. Se cargan abajo, en Editar orden.
        </p>
      )}
      <div>
        <label htmlFor="entrega-pdf" className={label}>
          Entregar en (opcional)
        </label>
        <input
          id="entrega-pdf"
          type="text"
          maxLength={300}
          value={entrega}
          onChange={(e) => setEntrega(e.target.value)}
          placeholder="ej. One Pack, calle y número, localidad"
          className={input}
        />
        {usadas.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-soft">Usadas antes:</span>
            {usadas.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setEntrega(d)}
                className="max-w-full truncate rounded-full border border-line bg-white px-3 py-1 hover:border-blush"
              >
                {d}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label htmlFor="obs-pdf" className={label}>
            Observaciones para el proveedor (opcional)
          </label>
          {notas && (
            <button type="button" onClick={() => setObs(notas)} className="text-xs font-medium text-rose-deep hover:underline">
              Copiar las notas de la orden
            </button>
          )}
        </div>
        <textarea
          id="obs-pdf"
          rows={3}
          maxLength={2000}
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          placeholder="ej. recibimos de lunes a viernes de 9 a 17"
          className={input}
        />
      </div>
      <BotonPdf
        href={`/api/compras/${id}/pdf`}
        datos={{ precios, entrega, observaciones: obs }}
        alDescargar={() => recordar(entrega)}
        nombre={nombre}
        className="rounded-lg bg-rose-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper disabled:opacity-60"
      >
        📄 Descargar PDF
      </BotonPdf>
    </div>
  );
}
