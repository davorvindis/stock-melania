"use client";

import { useEffect } from "react";

// baja hasta el detalle (#ancla) al abrir la página desde una tarjeta: como el contenido llega
// después que el marco de la página, el navegador solo no lo encuentra y se queda arriba
export function IrAlDetalle() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return null;
}
