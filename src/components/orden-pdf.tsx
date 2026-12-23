"use client";

import { useState } from "react";
import { BotonPdf } from "@/components/boton-pdf";
import { input, label } from "@/components/ui";

// opciones y descarga del PDF de la orden de compra para el proveedor
export function OrdenPdf({ id, nombre, notas, sinPrecio }: { id: string; nombre: string; notas: string | null; sinPrecio: number }) {
  const [precios, setPrecios] = useState(false);
  const [obs, setObs] = useState("");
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
          placeholder="ej. entregar en el depósito de lunes a viernes de 9 a 17"
          className={input}
        />
      </div>
      <BotonPdf
        href={`/api/compras/${id}/pdf`}
        datos={{ precios, observaciones: obs }}
        nombre={nombre}
        className="rounded-lg bg-rose-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper disabled:opacity-60"
      >
        📄 Descargar PDF
      </BotonPdf>
    </div>
  );
}
