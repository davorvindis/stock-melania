import "server-only";
import { db } from "./db";
import { getPedidoWix, pendientesItem } from "./wix/queries";
import { getPreventasDePedido, pendiente } from "./preventa";
import type { DatosRemito, RenglonRemito } from "./remito-pedido";

type Direccion = { addressLine?: string; addressLine2?: string; city?: string; subdivisionFullname?: string; postalCode?: string } | null;
const textoDireccion = (a: Direccion) =>
  a ? [a.addressLine, a.addressLine2, a.city, a.subdivisionFullname, a.postalCode ? `CP ${a.postalCode}` : ""].filter((x) => x && String(x).trim()).join(", ") : "";

// datos del remito de un pedido: lo armado + lo entregado por preventa con el mismo N°; null si no existe
export async function datosRemito(id: string): Promise<DatosRemito | null> {
  const r = await getPedidoWix(id);
  if (!r) return null;
  const { pedido: p, items } = r;

  const [raw, preventas] = await Promise.all([
    db()
      .from("channel_orders")
      .select("si:raw->shippingInfo, ri:raw->recipientInfo, bc:raw->billingInfo->contactDetails")
      .eq("id", id)
      .single()
      .then((x) => (x.data ?? {}) as { si?: Record<string, unknown> | null; ri?: Record<string, unknown> | null; bc?: Record<string, unknown> | null }),
    getPreventasDePedido(p.number),
  ]);

  const enCaja: RenglonRemito[] = [];
  const faltan: RenglonRemito[] = [];
  for (const it of items) {
    if (it.settled_action === "DESCARTADO" && it.reservations.length === 0) continue;
    const pend = it.reservations.length ? pendientesItem(it) : 0;
    const armado = Number(it.quantity) - pend;
    const nombre = it.name ?? it.external_sku ?? "Producto";
    if (armado > 0) enCaja.push({ nombre, sku: it.external_sku, cantidad: armado });
    if (pend > 0) faltan.push({ nombre, sku: it.external_sku, cantidad: pend });
  }
  for (const pv of preventas) {
    for (const l of pv.lines) {
      if (Number(l.delivered) > 0) enCaja.push({ nombre: l.product.name, sku: l.product.sku, cantidad: Number(l.delivered) });
      if (pendiente(l) > 0) faltan.push({ nombre: l.product.name, sku: l.product.sku, cantidad: pendiente(l) });
    }
  }

  const si = raw.si as { title?: string; logistics?: { shippingDestination?: { address?: Direccion }; pickupDetails?: unknown } } | null;
  const contacto = ((raw.ri as { contactDetails?: Record<string, string> } | null)?.contactDetails ?? raw.bc ?? {}) as Record<string, string>;
  const retiro = !!si?.logistics?.pickupDetails;
  const direccion = retiro ? "" : textoDireccion(si?.logistics?.shippingDestination?.address ?? (raw.ri as { address?: Direccion } | null)?.address ?? null);
  const nombreContacto = [contacto.firstName, contacto.lastName].filter(Boolean).join(" ");

  const fechaPedido = p.ordered_at
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(p.ordered_at))
    : null;
  return {
    numero: p.number ?? "—",
    fechaPedido,
    cliente: p.customer ?? (nombreContacto || "—"),
    telefono: contacto.phone ?? null,
    entrega: si?.title?.trim() || null,
    direccion: direccion || null,
    enCaja,
    pendiente: faltan,
  };
}
