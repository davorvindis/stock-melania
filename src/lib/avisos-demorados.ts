import "server-only";
import { db } from "./db";
import { can, type Profile } from "./auth";
import { getAvisosWix } from "./wix/queries";
import { getFeriados } from "./feriados";
import { demorado, metodoEntrega } from "@/components/pedido-badge";
import { diaAR, diasHabilesDesde } from "./dias-habiles";

// Aviso emergente de pedidos web pagados hace más de 3 días hábiles sin armar.
// Les sale a quienes arman pedidos en el Depósito (Yura, Francisco, Juan): encargada u operario
// con Pedidos Wix y ubicación Depósito. Sale UNA sola vez por día (no abrumar en semanas de mucho
// volumen): muestra los 5 más atrasados y cuántos más hay. Tienen que tocar "Entendido" para seguir;
// al día siguiente vuelve a salir si sigue habiendo demorados. Cada confirmación queda en Auditoría.

export const ACCION_VISTO = "pedido:aviso_demorado_visto";

export type PedidoDemorado = {
  id: string;
  number: string | null;
  customer: string | null;
  mayorista: boolean;
  entrega: string;
  dias: number;
  productos: { name: string; quantity: number }[];
};

const inicioDeHoyAR = () => `${diaAR.format(new Date())}T03:00:00Z`;

export async function pedidosDemorados(): Promise<PedidoDemorado[]> {
  const [wix, feriados] = await Promise.all([getAvisosWix(), getFeriados()]);
  const dem = wix.demorados.filter((p) => demorado(p, feriados));
  if (!dem.length) return [];
  const { data: items } = await db()
    .from("channel_order_items")
    .select("order_id, name, quantity")
    .in("order_id", dem.map((p) => p.id));
  return dem.map((p) => ({
    id: p.id,
    number: p.number,
    customer: p.customer,
    mayorista: !!p.wholesale,
    entrega: metodoEntrega(p).label,
    dias: diasHabilesDesde(p.paid_at!, feriados),
    productos: (items ?? []).filter((i) => i.order_id === p.id).map((i) => ({ name: i.name, quantity: Number(i.quantity) })),
  }));
}

async function armaEnDeposito(user: Profile) {
  if (user.role !== "MANAGER" && user.role !== "OPERATOR") return false;
  if (!can(user, "pedidos") || !user.location_id) return false;
  const { data } = await db().from("app_settings").select("value").eq("key", "wix").single();
  return (data?.value as { location_deposito?: string } | null)?.location_deposito === user.location_id;
}

// los demorados (del más atrasado al más nuevo), si esta persona todavía no vio el cartel hoy
export async function avisoDemoradosPara(user: Profile): Promise<PedidoDemorado[]> {
  if (!(await armaEnDeposito(user))) return [];
  const { count } = await db()
    .from("audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("action", ACCION_VISTO)
    .eq("actor", user.alias)
    .gte("at", inicioDeHoyAR());
  if (count) return [];
  const dem = await pedidosDemorados();
  return dem.sort((a, b) => b.dias - a.dias);
}

// para el Dashboard de Joel y Mel: quién confirmó hoy cada aviso
export async function confirmacionesDeHoy(ids: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!ids.length) return map;
  const { data } = await db()
    .from("audit_logs")
    .select("entity_id, actor, at")
    .eq("action", ACCION_VISTO)
    .gte("at", inicioDeHoyAR())
    .in("entity_id", ids)
    .order("at");
  for (const r of data ?? []) {
    const l = map.get(r.entity_id) ?? [];
    if (!l.includes(r.actor)) l.push(r.actor);
    map.set(r.entity_id, l);
  }
  return map;
}
