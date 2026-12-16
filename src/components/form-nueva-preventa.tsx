"use client";

import { useEffect, useRef, useState } from "react";

// montos como los acepta el servidor: vacío, "1500000", "1500000.50" o "1.500.000,50"
function montoValido(v: FormDataEntryValue | null) {
  let t = String(v ?? "").trim().replace(/\$|\s/g, "");
  if (!t) return true;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) && n >= 0;
}

function revisar(fd: FormData): string | null {
  if (String(fd.get("cliente") ?? "").trim().length < 2) return "Falta el cliente.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fd.get("fecha") ?? ""))) return "Falta la fecha.";
  const productos = fd.getAll("pv_producto").map(String);
  const cantidades = fd.getAll("pv_cantidad").map(String);
  let alguno = false;
  for (let i = 0; i < Math.max(productos.length, cantidades.length); i++) {
    const p = productos[i] ?? "";
    const c = cantidades[i] ?? "";
    if (!p && !c) continue;
    if (!p) return `Producto ${i + 1}: elegilo de la lista que se despliega al escribir (no alcanza con escribir el nombre).`;
    if (!(Number(c) > 0)) return `Producto ${i + 1}: poné la cantidad.`;
    alguno = true;
  }
  if (!alguno) return "Agregá al menos un producto (elegilo de la lista que se despliega al escribir).";
  if (!montoValido(fd.get("total"))) return "El total no es un monto válido (ej. 1.500.000).";
  if (!montoValido(fd.get("abonado"))) return "El monto abonado no es válido (ej. 500.000).";
  if (String(fd.get("abonado") ?? "").trim() && !String(fd.get("medio") ?? "")) return "Pusiste un monto abonado: elegí el medio de pago.";
  return null;
}

// formulario de nueva preventa: revisa los datos antes de enviar y muestra el error
// al lado del botón Guardar, sin borrar lo que se cargó. Si el error viene del servidor
// (llega por ?error=), se muestra en el mismo lugar y se lleva la pantalla hasta ahí.
export function FormNuevaPreventa({
  action,
  errorServidor,
  children,
  pie,
}: {
  action: (fd: FormData) => void | Promise<void>;
  errorServidor?: string;
  children: React.ReactNode;
  pie: React.ReactNode;
}) {
  const [error, setError] = useState<string | null>(errorServidor ?? null);
  const aviso = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) aviso.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [error]);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const msg = revisar(new FormData(e.currentTarget));
        if (msg) {
          e.preventDefault();
          setError(msg);
        } else setError(null);
      }}
      className="mt-3 grid gap-3 sm:grid-cols-4"
    >
      {children}
      <div className="sm:col-span-4">
        {error && (
          <div ref={aviso} role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            ⚠ No se guardó: {error}
          </div>
        )}
        {pie}
      </div>
    </form>
  );
}
