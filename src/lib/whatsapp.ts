// Aviso por WhatsApp a la clienta: arma el número en el formato que pide WhatsApp y el mensaje de "listo para retirar".
// El mensaje lo envían los chicos desde el WhatsApp del Store; el sistema solo abre el chat con el texto escrito.

export const RETIRO_DIRECCION = "Paraguay 2041 5°A (CABA)";
export const RETIRO_HORARIO = "de lunes a viernes de 10 a 18:30 hs";

// Wix guarda el teléfono en formatos variados (+54 11…, +549…, 11…, 011 15…, con espacios).
// Devuelve solo dígitos con código de país (celulares de Argentina: 549 + área + número) o null si no se puede usar.
export function telefonoWhatsApp(crudo: string | null | undefined): string | null {
  if (!crudo) return null;
  const internacional = crudo.trim().startsWith("+");
  let d = crudo.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("54")) {
    d = d.slice(2);
  } else if (internacional) {
    // otro país: se usa tal cual
    return d.length >= 8 && d.length <= 15 ? d : null;
  }
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  // número local con el 15 del celular después del código de área (ej. 11 15 1234 5678)
  if (d.length === 12) {
    for (const area of [2, 3, 4]) {
      if (d.slice(area, area + 2) === "15") {
        d = d.slice(0, area) + d.slice(area + 2);
        break;
      }
    }
  }
  return d.length === 10 ? `549${d}` : null;
}

function primerNombre(cliente: string | null | undefined): string {
  const n = (cliente ?? "").trim().split(/\s+/)[0] ?? "";
  if (!n) return "";
  return n.charAt(0).toLocaleUpperCase("es-AR") + n.slice(1).toLocaleLowerCase("es-AR");
}

export function mensajeRetiro(cliente: string | null | undefined, numero: string | null | undefined): string {
  const nombre = primerNombre(cliente);
  return (
    `Hola${nombre ? ` ${nombre}` : ""}, ¿cómo estás? Te escribimos de Melania Professional. ` +
    `Tu pedido${numero ? ` #${numero}` : ""} ya está listo para retirar en ${RETIRO_DIRECCION}, ${RETIRO_HORARIO}. ¡Te esperamos!`
  );
}
