"use client";

import { useState } from "react";

// Descarga un PDF generado por una ruta /api/... En el celular abre el menú de compartir
// (Guardar en Archivos, WhatsApp, Mail...), porque en el iPhone el link directo deja
// el PDF abierto sin forma de guardarlo. En la compu lo descarga como siempre.
// Con datos, los manda por POST (opciones o textos que no tienen que ir en la dirección).
export function BotonPdf({ href, nombre, datos, alDescargar, children, className }: { href: string; nombre: string; datos?: Record<string, unknown>; alDescargar?: () => void; children: React.ReactNode; className?: string }) {
  const [estado, setEstado] = useState<"listo" | "generando" | "error">("listo");
  // si el iPhone no deja abrir el menú de compartir después de esperar el PDF, queda listo para otro toque
  const [pendiente, setPendiente] = useState<File | null>(null);

  async function compartir(archivo: File) {
    try {
      await navigator.share({ files: [archivo], title: nombre });
    } catch (e) {
      const n = (e as Error).name;
      if (n === "NotAllowedError") return setPendiente(archivo);
      if (n !== "AbortError") throw e; // cerró el menú: no es error
    }
    setPendiente(null);
  }

  async function descargar() {
    setEstado("generando");
    try {
      const r = await fetch(href, {
        cache: "no-store",
        ...(datos && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) }),
      });
      if (!r.ok) throw new Error(await r.text());
      const blob = await r.blob();
      alDescargar?.();
      const archivo = new File([blob], nombre, { type: "application/pdf" });
      const celular = window.matchMedia("(pointer: coarse)").matches;
      if (celular && navigator.canShare?.({ files: [archivo] })) {
        await compartir(archivo);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button type="button" onClick={descargar} disabled={estado === "generando"} className={className}>
        {estado === "generando" ? "Generando PDF…" : children}
      </button>
      {pendiente && (
        <button type="button" onClick={() => compartir(pendiente).catch(() => setEstado("error"))} className={`mt-2 ${className ?? ""}`}>
          PDF listo: tocá para guardarlo o compartirlo
        </button>
      )}
      {estado === "error" && <span className="mt-1 text-xs text-red-700">No se pudo generar el PDF. Probá de nuevo.</span>}
    </span>
  );
}
