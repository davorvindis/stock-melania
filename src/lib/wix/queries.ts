import "server-only";
import { db } from "../db";

export type PedidoWix = {
  id: string;
  external_id: string;
  number: string | null;
  channel_type: string | null;
  customer: string | null;
  email: string | null;
  wix_status: string | null;
  payment_status: string | null;
  fulfillment_status: string | null;
  state: "NEW" | "RESERVED" | "PARTIAL" | "PROCESSED" | "RELEASED" | "CANCELED" | "IGNORED";
  location: { id: string; name: string } | null;
  total: number | null;
  currency: string | null;
  ordered_at: string | null;
  paid_at: string | null;
  processed_at: string | null;
  processed_by: string | null;
  review_reason: string | null;
  wholesale: boolean;
  envio_titulo: string | null; // método de entrega elegido en Wix (shippingInfo.title)
  wix_fulfilled: boolean;
  delivery_status: "DISPATCHED" | "PICKED_UP" | null; // después de procesado: salió del local
  delivered_at: string | null;
  delivered_by: string | null;
  customer_notified_at: string | null; // para retirar: cuándo se le avisó a la clienta que está listo
  customer_notified_by: string | null;
  tracking_number: string | null; // seguimiento Correo Argentino
  tracking_synced: boolean;
  tracking_error: string | null;
  refund_resolution: "RETURNED" | "NOT_RETURNED" | null; // reembolso en el POS: si el producto volvió al Store
  refund_resolved_at: string | null;
  refund_resolved_by: string | null;
  hold_reason: string | null; // en espera: no se despacha a propósito (ej. espera otro producto)
  hold_since: string | null;
  hold_by: string | null;
  hold_products: string[];
  pago_parcial_pagado: string | null; // Wix balanceSummary: lo cobrado y lo que falta (pago parcial)
  pago_parcial_saldo: string | null;
  created_at: string;
  updated_at: string;
};

export type ItemPedido = {
  id: string;
  external_line_id: string;
  external_sku: string | null;
  name: string | null;
  quantity: number;
  unit_price: number | null;
  resolved: boolean;
  note: string | null;
  settled_action: "DESCONTADO" | "DESCARTADO" | null;
  settled_note: string | null;
  reservations: {
    id: string;
    per_unit: number;
    quantity: number;
    consumed: number;
    released: number;
    to_return: number; // despachado de más: sacar del paquete al rearmar
    refunded_kept: number; // reembolsado sin volver al stock
    status: "ACTIVE" | "CONSUMED" | "RELEASED";
    sale_type: string;
    product: { id: string; sku: string; name: string; unit: string };
  }[];
};

export type Reembolso = { id: string; item_id: string; quantity: number; returned: boolean; actor: string; created_at: string };

// unidades del ítem ya armadas que todavía se pueden reembolsar (mínimo entre sus productos)
export function reembolsablesItem(it: ItemPedido): number {
  if (it.reservations.length === 0) return 0;
  return Math.min(...it.reservations.map((r) => Math.floor((Number(r.consumed) - Number(r.refunded_kept)) / Number(r.per_unit))));
}

export type Fulfillment = { id: string; quantity: number; actor: string; created_at: string; wix_synced: boolean; wix_error: string | null; item_id: string };

export const ESTADOS_PEDIDO: Record<PedidoWix["state"], string> = {
  NEW: "Nuevo",
  RESERVED: "Reservado",
  PARTIAL: "Parcial",
  PROCESSED: "Procesado",
  RELEASED: "Liberado",
  CANCELED: "Cancelado",
  IGNORED: "Ignorado",
};

export const ESTADOS_ENTREGA: Record<"DISPATCHED" | "PICKED_UP", string> = {
  DISPATCHED: "Despachado",
  PICKED_UP: "Retirado",
};

const SELECT = "id, external_id, number, channel_type, customer, email, wix_status, payment_status, fulfillment_status, state, location:locations(id, name), total, currency, ordered_at, paid_at, processed_at, processed_by, review_reason, wix_fulfilled, delivery_status, delivered_at, delivered_by, customer_notified_at, customer_notified_by, tracking_number, tracking_synced, tracking_error, refund_resolution, refund_resolved_at, refund_resolved_by, hold_reason, hold_since, hold_by, hold_products, wholesale, envio_titulo:raw->shippingInfo->>title, pago_parcial_pagado:raw->balanceSummary->paid->>amount, pago_parcial_saldo:raw->balanceSummary->balance->>amount, created_at, updated_at";

export const PEDIDOS_POR_PAGINA = 50;
// delivery_rank (columna calculada en la base, misma regla que metodoEntrega)
export const RANGO_ENTREGA: Record<string, number> = { MOTO: 1, CORREO: 2, RETIRO: 3 };

type FiltrosPedidos = { estado?: string; canal?: string; q?: string; desde?: string; hasta?: string; revisar?: boolean; entrega?: string; pagina?: number };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filtrarPedidos<Q extends { in: any; eq: any; is: any; neq: any; not: any; gte: any; lte: any; or: any }>(q: Q, f: FiltrosPedidos): Q {
  if (f.estado === "pendientes") q = q.in("state", ["RESERVED", "PARTIAL"]);
  else if (f.estado === "PROCESSED") q = q.eq("state", "PROCESSED").is("delivery_status", null); // armado, falta que salga
  else if (f.estado === "DISPATCHED" || f.estado === "PICKED_UP") q = q.eq("state", "PROCESSED").eq("delivery_status", f.estado);
  else if (f.estado) q = q.eq("state", f.estado);
  if (f.canal === "POS") q = q.eq("channel_type", "POS");
  else if (f.canal === "WEB") q = q.neq("channel_type", "POS");
  if (f.revisar) q = q.not("review_reason", "is", null);
  if (f.desde) q = q.gte("ordered_at", `${f.desde}T00:00:00-03:00`);
  if (f.hasta) q = q.lte("ordered_at", `${f.hasta}T23:59:59-03:00`);
  if (f.q) {
    const t = f.q.replace(/[%,()]/g, "").trim();
    if (t) q = q.or(`number.ilike.%${t}%,customer.ilike.%${t}%,email.ilike.%${t}%`);
  }
  return q;
}

// una página de pedidos + el total y cuántos hay por método de entrega (con los mismos filtros)
export async function getPedidosWix(f: FiltrosPedidos): Promise<{ pedidos: PedidoWix[]; total: number; porEntrega: Record<string, number> }> {
  const desde = (Math.max(1, f.pagina ?? 1) - 1) * PEDIDOS_POR_PAGINA;
  let q = filtrarPedidos(db().from("channel_orders").select(SELECT, { count: "exact" }), f);
  if (f.entrega && RANGO_ENTREGA[f.entrega]) q = q.eq("delivery_rank", RANGO_ENTREGA[f.entrega]);
  // "Para armar": primero lo que sale antes (moto ~13 h, correo hasta 18 h, retiro), el más viejo primero
  q = f.estado === "pendientes"
    ? q.order("delivery_rank").order("ordered_at", { ascending: true, nullsFirst: false })
    : q.order("ordered_at", { ascending: false, nullsFirst: false });
  const conteos = Object.entries(RANGO_ENTREGA).map(async ([clave, rango]) => {
    const { count, error } = await filtrarPedidos(db().from("channel_orders").select("id", { count: "exact", head: true }), f).eq("delivery_rank", rango);
    if (error) throw new Error(error.message);
    return [clave, count ?? 0] as const;
  });
  const [{ data, error, count }, porEntrega] = await Promise.all([q.range(desde, desde + PEDIDOS_POR_PAGINA - 1), Promise.all(conteos)]);
  if (error) throw new Error(error.message);
  return { pedidos: (data ?? []) as unknown as PedidoWix[], total: count ?? 0, porEntrega: Object.fromEntries(porEntrega) };
}

export async function getPedidoWix(id: string): Promise<{ pedido: PedidoWix; items: ItemPedido[]; fulfillments: Fulfillment[]; reembolsos: Reembolso[] } | null> {
  const cli = db();
  const [p, it, fu, re] = await Promise.all([
    cli.from("channel_orders").select(SELECT).eq("id", id).maybeSingle(),
    cli
      .from("channel_order_items")
      .select("id, external_line_id, external_sku, name, quantity, unit_price, resolved, note, settled_action, settled_note, reservations(id, per_unit, quantity, consumed, released, to_return, refunded_kept, status, sale_type, product:products(id, sku, name, unit))")
      .eq("order_id", id)
      .order("external_line_id"),
    cli.from("channel_order_fulfillments").select("id, quantity, actor, created_at, wix_synced, wix_error, item_id").eq("order_id", id).order("created_at"),
    cli.from("channel_order_refunds").select("id, item_id, quantity, returned, actor, created_at").eq("order_id", id).order("created_at"),
  ]);
  for (const r of [p, it, fu, re]) if (r.error) throw new Error(r.error.message);
  if (!p.data) return null;
  return {
    pedido: p.data as unknown as PedidoWix,
    items: (it.data ?? []) as unknown as ItemPedido[],
    fulfillments: (fu.data ?? []) as Fulfillment[],
    reembolsos: (re.data ?? []) as Reembolso[],
  };
}

// avisos "A revisar" ya resueltos de un pedido (quién, cuándo, qué se hizo)
export type RevisionPedido = { id: string; reason: string; note: string; reviewed_by: string; reviewed_at: string };
export async function getRevisionesPedido(orderId: string): Promise<RevisionPedido[]> {
  const { data, error } = await db()
    .from("channel_order_reviews")
    .select("id, reason, note, reviewed_by, reviewed_at")
    .eq("order_id", orderId)
    .order("reviewed_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as RevisionPedido[];
}

// unidades del ítem todavía reservadas (mínimo entre sus productos)
export function pendientesItem(it: ItemPedido): number {
  const act = it.reservations.filter((r) => r.status === "ACTIVE");
  if (act.length === 0) return 0;
  return Math.min(...act.map((r) => Math.floor((Number(r.quantity) - Number(r.consumed) - Number(r.released)) / Number(r.per_unit))));
}

// disponible por producto en una ubicación (vista v_stock_disponible)
export async function getDisponibles(locationId: string, productIds?: string[]): Promise<Map<string, { on_hand: number; sellable: number; reserved: number; available: number }>> {
  let q = db().from("v_stock_disponible").select("product_id, on_hand, sellable, reserved, available").eq("location_id", locationId);
  if (productIds && productIds.length) q = q.in("product_id", productIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r) => [r.product_id, { on_hand: Number(r.on_hand), sellable: Number(r.sellable), reserved: Number(r.reserved), available: Number(r.available) }]));
}

// reservado por producto+ubicación (para Stock y Nuevo movimiento)
export async function getReservados(): Promise<Map<string, number>> {
  const { data, error } = await db().from("v_stock_disponible").select("product_id, location_id, reserved").gt("reserved", 0);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r) => [`${r.product_id}|${r.location_id}`, Number(r.reserved)]));
}

// reservado para preventa por producto|ubicación (preorder_holds, vía la vista)
export async function getReservadosPreventa(): Promise<Map<string, number>> {
  const { data, error } = await db().from("v_stock_disponible").select("product_id, location_id, preventa").gt("preventa", 0);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r) => [`${r.product_id}|${r.location_id}`, Number(r.preventa)]));
}

// avisos para el Dashboard
export async function getAvisosWix(): Promise<{ demorados: PedidoWix[]; revisar: PedidoWix[]; enabled: boolean; configurado: boolean }> {
  const cli = db();
  const hace3 = new Date(Date.now() - 3 * 86400_000).toISOString();
  const [s, dem, rev] = await Promise.all([
    cli.from("app_settings").select("value").eq("key", "wix").single(),
    cli.from("channel_orders").select(SELECT).in("state", ["RESERVED", "PARTIAL"]).lt("paid_at", hace3).order("paid_at"),
    cli.from("channel_orders").select(SELECT).not("review_reason", "is", null).not("state", "in", "(IGNORED)").order("updated_at", { ascending: false }).limit(50),
  ]);
  if (s.error) throw new Error(s.error.message);
  if (dem.error) throw new Error(dem.error.message);
  if (rev.error) throw new Error(rev.error.message);
  const v = s.data.value as { enabled: boolean; activated_at: string | null };
  return {
    demorados: (dem.data ?? []) as unknown as PedidoWix[],
    revisar: (rev.data ?? []) as unknown as PedidoWix[],
    enabled: !!v.enabled,
    configurado: !!v.activated_at,
  };
}

export type EventoRow = {
  id: string;
  event_id: string;
  event_type: string;
  entity_id: string | null;
  source: string;
  received_at: string;
  processed_at: string | null;
  status: string;
  attempts: number;
  result: string | null;
  error: string | null;
};

export async function getEventosWix(limite = 60, estados?: string[]): Promise<EventoRow[]> {
  let q = db()
    .from("integration_events")
    .select("id, event_id, event_type, entity_id, source, received_at, processed_at, status, attempts, result, error")
    .order("received_at", { ascending: false })
    .limit(limite);
  if (estados) q = q.in("status", estados);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as EventoRow[];
}

export async function contarEventos(): Promise<Record<string, number>> {
  const c: Record<string, number> = {};
  await Promise.all(
    ["PENDING", "PAUSED", "ERROR"].map(async (st) => {
      const { count, error } = await db().from("integration_events").select("id", { count: "exact", head: true }).eq("status", st);
      if (error) throw new Error(error.message);
      c[st] = count ?? 0;
    })
  );
  return c;
}

export async function resumenEquivalenciasWix(): Promise<{ total: number; mapeadas: number; sinSeguimiento: number; conError: number; ultimaSync: string | null }> {
  const { data, error } = await db().from("channel_skus").select("wix_product_id, wix_tracked, wix_sync_error, wix_last_sync_at").eq("active", true);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  let ultima: string | null = null;
  for (const r of rows) if (r.wix_last_sync_at && (!ultima || r.wix_last_sync_at > ultima)) ultima = r.wix_last_sync_at;
  return {
    total: rows.length,
    mapeadas: rows.filter((r) => r.wix_product_id).length,
    sinSeguimiento: rows.filter((r) => r.wix_tracked === false).length,
    conError: rows.filter((r) => r.wix_sync_error).length,
    ultimaSync: ultima,
  };
}

// ── Ventas sin descontar (sin SKU / sin equivalencia / sin stock) ───

export type SinDescontar = {
  item_id: string;
  order_id: string;
  number: string | null;
  channel_type: string | null;
  state: string;
  ordered_at: string | null;
  customer: string | null;
  external_sku: string | null;
  name: string | null;
  quantity: number;
  note: string | null;
};

export async function getSinDescontar(): Promise<SinDescontar[]> {
  const { data, error } = await db().from("v_wix_sin_descontar").select("*").order("ordered_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as SinDescontar[];
}

export async function contarSinDescontar(): Promise<number> {
  const { count, error } = await db().from("v_wix_sin_descontar").select("item_id", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export type Regularizado = {
  id: string;
  name: string | null;
  external_sku: string | null;
  quantity: number;
  settled_at: string;
  settled_by: string;
  settled_action: "DESCONTADO" | "DESCARTADO";
  settled_quantity: number | null;
  settled_note: string | null;
  order: { id: string; number: string | null; channel_type: string | null };
  product: { sku: string; name: string } | null;
};

export async function getRegularizados(limite = 50): Promise<Regularizado[]> {
  const { data, error } = await db()
    .from("channel_order_items")
    .select(
      "id, name, external_sku, quantity, settled_at, settled_by, settled_action, settled_quantity, settled_note, order:channel_orders(id, number, channel_type), product:products!channel_order_items_settled_product_id_fkey(sku, name)"
    )
    .not("settled_at", "is", null)
    .order("settled_at", { ascending: false })
    .limit(limite);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Regularizado[];
}

// cartel de la pestaña Stock: si Wix está mostrando nuestro stock y qué productos se publican
export type EstadoWixStock = {
  activo: boolean;
  ultima: string | null;
  errores: number;
  pendientes: number;
  diferencias: number | null;
  productos: Set<string>;
};

export async function getEstadoWixStock(): Promise<EstadoWixStock> {
  const cli = db();
  const [set, eqs, cola] = await Promise.all([
    cli.from("app_settings").select("value").eq("key", "wix").single(),
    cli
      .from("channel_skus")
      .select("wix_sync_error, wix_last_sync_at, lines:channel_sku_lines(product_id)")
      .eq("active", true)
      .eq("publish_stock", true)
      .not("wix_product_id", "is", null),
    cli.from("wix_sync_queue").select("product_id", { count: "exact", head: true }),
  ]);
  if (set.error) throw new Error(set.error.message);
  if (eqs.error) throw new Error(eqs.error.message);
  const v = set.data.value as { enabled?: boolean; sync_inventory?: boolean; last_reconcile_diffs?: number | null };
  const rows = (eqs.data ?? []) as unknown as { wix_sync_error: string | null; wix_last_sync_at: string | null; lines: { product_id: string }[] }[];
  let ultima: string | null = null;
  for (const r of rows) if (r.wix_last_sync_at && (!ultima || r.wix_last_sync_at > ultima)) ultima = r.wix_last_sync_at;
  return {
    activo: !!v.enabled && !!v.sync_inventory,
    ultima,
    errores: rows.filter((r) => r.wix_sync_error).length,
    pendientes: cola.count ?? 0,
    diferencias: v.last_reconcile_diffs ?? null,
    productos: new Set(rows.flatMap((r) => r.lines.map((l) => l.product_id))),
  };
}
