import "server-only";
import { db } from "./db";
import { ubicacionFija, type Profile } from "./auth";

// Tanda de Monodosis 1 y 2 (orden de compra a One Pack por 120.000 pares).
// Se vende en preventa hasta el tope; lo que queda (120.000 − tope) es para tener
// stock propio de venta minorista y mayorista chica hasta que llegue la próxima tanda.
// "Vendidas o reservadas" = lo que ya tenemos comprometido de la tanda:
//   preventas no canceladas (entregadas o no) desde `desde`
//   + ventas sueltas (web, Store, mayorista sin preventa) de los lotes de la tanda, sin las revertidas
//     (las entregas de preventa no se suman: ya están en la preventa)
//   + pedidos web pagados que todavía tienen pares reservados.
// Para una tanda nueva: cambiar estos datos (y `desde`, para no contar la anterior).
export const TANDA_MONODOSIS = {
  nombre: "Monodosis 1 y 2",
  productId: "f380663c-6774-462a-9233-6fe6dc1db7c0",
  ordenCompraId: "ae616984-9396-40a6-b407-6eb104ccf4b5",
  // ubicación del laboratorio (donde están mientras les pegan el sticker)
  laboratorioId: "3a1b77b1-4c23-4760-9687-7c1eb30c4f74",
  total: 120_000,
  topePreventa: 110_000,
  desde: "2026-10-01",
  // los lotes de la tanda son los que entraron por ingreso desde la fecha de la orden de compra
  lotesDesde: "2026-11-04",
};

// la ven Joel, Mel y Yura: administradores y gerentes con la pestaña Preventa habilitada a mano
export function veTandaMonodosis(u: Profile): boolean {
  return (u.role === "ADMIN" || u.role === "MANAGER") && u.permissions?.preventa === true;
}

// el avance de entregas (tortita + preventas sin entrega, sin montos) también lo ven los chicos del
// Depósito (Juan y Francisco): operadores que no están atados a una ubicación (Karla está fija en el Store)
export function veAvanceEntregas(u: Profile): boolean {
  return veTandaMonodosis(u) || (u.role === "OPERATOR" && !ubicacionFija(u));
}

export type ResumenTanda = {
  total: number;
  tope: number;
  vendidas: number; // total vendido o reservado (lo que hay que entregar)
  enPreventa: number;
  preventas: number;
  sueltasMinorista: number; // web y Store
  sueltasMayorista: number; // mayorista sin preventa
  pedidosWeb: number; // pedidos web pagados sin armar (reservados)
  // por estado (como lo pidió Yura)
  pendienteEntrega: number; // vendidas que todavía no se entregaron: preventa pendiente + pedidos web sin armar
  preventaPendiente: number;
  entregadas: number; // ya salieron del stock: entregas de preventa + ventas sueltas
  preventaEntregada: number;
  stockConSticker: number; // hoy en Depósito y Store (sin cuarentena ni laboratorio)
  apartadoPreventa: number; // reservado para preventa
  libre: number; // stock con sticker − apartado preventa − pedidos web
  otrasSalidas: number; // roturas, uso interno, kits armados
  ajusteRecuento: number; // neto de ajustes por recuento en los lotes de la tanda (negativo = faltante)
  recibidas: number; // recibidas de la orden de compra (con y sin sticker)
  sinSticker: number; // en cuarentena (llegaron sin sticker)
  enLaboratorio: number; // mandadas a One Pack a pegar el sticker
  conSticker: number; // recibidas − sin sticker − en el laboratorio
  faltaRecibir: number;
  restanPreventa: number;
  stockPropio: number;
  llegoAlTope: boolean;
  // preventas por estado de entrega (de este producto)
  preventasCompletas: number;
  preventasParciales: number;
  parciales: PreventaSinEntrega[]; // recibieron una parte, primero las que menos recibieron
  sinEntrega: PreventaSinEntrega[]; // todavía no recibieron nada, de la más vieja a la más nueva
};

export type PreventaSinEntrega = { id: string; cliente: string; fecha: string; pedido: string | null; cantidad: number; entregado: number };

export async function getResumenTanda(): Promise<ResumenTanda> {
  const t = TANDA_MONODOSIS;
  const cli = db();
  const [lineas, oc, saldos, ingresos, entregas, reversiones, reservas, holds] = await Promise.all([
    cli
      .from("preorder_lines")
      .select("quantity, delivered, preorder:preorders!inner(id, status, order_date, customer, order_ref, created_at)")
      .eq("product_id", t.productId)
      .neq("preorder.status", "CANCELADA")
      .gte("preorder.order_date", t.desde),
    cli.from("purchase_order_lines").select("quantity, received_qty").eq("order_id", t.ordenCompraId).eq("product_id", t.productId),
    cli.from("stock_balances").select("quantity, location:locations(id, is_quarantine)").eq("product_id", t.productId).gt("quantity", 0),
    cli.from("inventory_movements").select("lot_id").eq("product_id", t.productId).eq("type", "RECEIPT").gte("occurred_at", t.lotesDesde).not("lot_id", "is", null),
    cli.from("preorder_deliveries").select("movement_id, line:preorder_lines!inner(product_id)").eq("line.product_id", t.productId).range(0, 9999),
    cli.from("inventory_movements").select("reversal_of").eq("product_id", t.productId).eq("type", "REVERSAL").range(0, 9999),
    cli.from("reservations").select("quantity, consumed, released").eq("product_id", t.productId).eq("status", "ACTIVE"),
    cli.from("preorder_holds").select("quantity").eq("product_id", t.productId),
  ]);
  for (const r of [lineas, oc, saldos, ingresos, entregas, reversiones, reservas, holds]) if (r.error) throw new Error(r.error.message);

  // dónde están los pares (cuarentena = sin sticker; One Pack = pegando el sticker)
  const filasSaldo = (saldos.data ?? []) as unknown as { quantity: number; location: { id: string; is_quarantine: boolean } }[];
  const sumar = (f: (l: { id: string; is_quarantine: boolean }) => boolean) =>
    filasSaldo.filter((r) => f(r.location)).reduce((s, r) => s + Number(r.quantity), 0);
  const sinSticker = sumar((l) => l.is_quarantine);
  const enLaboratorio = sumar((l) => l.id === t.laboratorioId);

  // preventas
  const filas = (lineas.data ?? []) as unknown as { quantity: number; delivered: number; preorder: { id: string } }[];
  const enPreventa = filas.reduce((s, l) => s + Number(l.quantity), 0);
  const preventaEntregada = filas.reduce((s, l) => s + Number(l.delivered), 0);
  const stockConSticker = sumar((l) => !l.is_quarantine && l.id !== t.laboratorioId);
  const apartadoPreventa = (holds.data ?? []).reduce((s, h) => s + Number(h.quantity), 0);
  const preventas = new Set(filas.map((l) => l.preorder.id)).size;
  // por preventa (puede tener más de un renglón del producto): sin nada, parcial o completa
  type Pv = { id: string; customer: string; order_date: string; order_ref: string | null; created_at: string };
  const porPreventa = new Map<string, { p: Pv; pedido: number; entregado: number }>();
  for (const l of filas as unknown as { quantity: number; delivered: number; preorder: Pv }[]) {
    const x = porPreventa.get(l.preorder.id) ?? { p: l.preorder, pedido: 0, entregado: 0 };
    x.pedido += Number(l.quantity);
    x.entregado += Number(l.delivered);
    porPreventa.set(l.preorder.id, x);
  }
  const estados = [...porPreventa.values()];
  const aFila = (x: (typeof estados)[number]): PreventaSinEntrega => ({
    id: x.p.id, cliente: x.p.customer, fecha: x.p.order_date, pedido: x.p.order_ref, cantidad: x.pedido, entregado: x.entregado,
  });
  const parciales = estados
    .filter((x) => x.entregado > 0 && x.entregado < x.pedido)
    .sort((a, b) => a.entregado / a.pedido - b.entregado / b.pedido)
    .map(aFila);
  const sinEntrega: PreventaSinEntrega[] = estados
    .filter((x) => x.entregado <= 0 && x.pedido > 0)
    .sort((a, b) => a.p.order_date.localeCompare(b.p.order_date) || a.p.created_at.localeCompare(b.p.created_at))
    .map(aFila);
  const preventasCompletas = estados.filter((x) => x.entregado >= x.pedido).length;
  const preventasParciales = parciales.length;

  // ventas sueltas de los lotes de la tanda (sin entregas de preventa ni revertidas)
  const lotes = [...new Set((ingresos.data ?? []).map((m) => m.lot_id as string))];
  let sueltasMinorista = 0;
  let sueltasMayorista = 0;
  let ajusteRecuento = 0;
  if (lotes.length > 0) {
    const ventas = await cli
      .from("inventory_movements")
      .select("id, type, quantity, from_location_id, to_location_id")
      .eq("product_id", t.productId)
      .in("type", ["SALE", "WHOLESALE_SALE", "COUNT_ADJUSTMENT"])
      .in("lot_id", lotes)
      .range(0, 49999);
    if (ventas.error) throw new Error(ventas.error.message);
    const dePreventa = new Set((entregas.data ?? []).map((d) => d.movement_id as string));
    const revertidas = new Set((reversiones.data ?? []).map((r) => r.reversal_of as string));
    for (const v of ventas.data ?? []) {
      if (dePreventa.has(v.id) || revertidas.has(v.id)) continue;
      // ajuste por recuento: sale de una ubicación = faltante; entra = sobrante
      if (v.type === "COUNT_ADJUSTMENT") ajusteRecuento += v.to_location_id ? Number(v.quantity) : -Number(v.quantity);
      else if (v.type === "SALE") sueltasMinorista += Number(v.quantity);
      else sueltasMayorista += Number(v.quantity);
    }
  }
  const pedidosWeb = (reservas.data ?? []).reduce((s, r) => s + Number(r.quantity) - Number(r.consumed) - Number(r.released), 0);

  const vendidas = enPreventa + sueltasMinorista + sueltasMayorista + pedidosWeb;
  const recibidas = (oc.data ?? []).reduce((s, l) => s + Number(l.received_qty), 0);
  const conSticker = Math.max(0, recibidas - sinSticker - enLaboratorio);
  const entregadas = preventaEntregada + sueltasMinorista + sueltasMayorista;
  return {
    total: t.total,
    pendienteEntrega: enPreventa - preventaEntregada + pedidosWeb,
    preventaPendiente: enPreventa - preventaEntregada,
    entregadas,
    preventaEntregada,
    stockConSticker,
    apartadoPreventa,
    libre: Math.max(0, stockConSticker - apartadoPreventa - pedidosWeb),
    // lo que entró con sticker y no está ni entregado ni en stock (roturas, uso interno, kits)
    otrasSalidas: Math.max(0, conSticker - entregadas - stockConSticker + ajusteRecuento),
    ajusteRecuento,
    tope: t.topePreventa,
    vendidas,
    enPreventa,
    preventas,
    sueltasMinorista,
    sueltasMayorista,
    pedidosWeb,
    recibidas,
    sinSticker,
    enLaboratorio,
    conSticker,
    faltaRecibir: Math.max(0, t.total - recibidas),
    restanPreventa: Math.max(0, t.topePreventa - vendidas),
    // lo que queda para nosotros: 120.000 menos el tope (o menos lo vendido, si se pasó del tope)
    stockPropio: Math.max(0, t.total - Math.max(vendidas, t.topePreventa)),
    llegoAlTope: vendidas >= t.topePreventa,
    preventasCompletas,
    preventasParciales,
    parciales,
    sinEntrega,
  };
}
