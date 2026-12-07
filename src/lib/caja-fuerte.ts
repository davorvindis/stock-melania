import "server-only";
import { db } from "./db";

// Caja fuerte: solo efectivo (pesos y USD).
// Entra: pagos de cierres ENVIADOS con "¿Dónde ingresó el dinero?" = Caja fuerte
//        (columna Efectivo en pesos, columna Pago USD en dólares) + ingresos manuales aprobados.
// Sale: retiros aprobados. Lo pendiente de aprobación se muestra aparte.
// Traspasos con la caja chica (solo pesos, sin aprobación): A_CAJA_CHICA resta, DE_CAJA_CHICA suma.

export type MovimientoCF = {
  id: string;
  kind: "RETIRO" | "INGRESO" | "A_CAJA_CHICA" | "DE_CAJA_CHICA";
  scope: "TOTAL" | "PARCIAL" | null;
  movement_date: string;
  amount: number;
  currency: "ARS" | "USD";
  person: string | null;
  notes: string | null;
  status: "PENDIENTE" | "APROBADO" | "RECHAZADO";
  requested_by: string;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
};

export const esTraspaso = (k: MovimientoCF["kind"]) => k === "A_CAJA_CHICA" || k === "DE_CAJA_CHICA";
export const sumaAlSaldo = (k: MovimientoCF["kind"]) => k === "INGRESO" || k === "DE_CAJA_CHICA";

export type EntradaCierre = { fecha: string; cliente: string | null; ars: number; usd: number };

const esCajaFuerte = (s: string | null) => (s ?? "").trim().toLowerCase() === "caja fuerte";

export async function getCajaFuerte() {
  const [movs, lineas] = await Promise.all([
    db().from("cash_vault_movements").select("*").order("movement_date", { ascending: false }).order("requested_at", { ascending: false }),
    db()
      .from("cash_closing_lines")
      .select("customer, cash, usd, account, closing:cash_closings!inner(closing_date, status)")
      .ilike("account", "%caja fuerte%")
      .eq("closing.status", "ENVIADO"),
  ]);
  if (movs.error) throw new Error(movs.error.message);
  if (lineas.error) throw new Error(lineas.error.message);
  const movimientos = (movs.data ?? []).map((m) => ({ ...m, amount: Number(m.amount) })) as MovimientoCF[];
  type L = { customer: string | null; cash: number | null; usd: number | null; account: string | null; closing: { closing_date: string } };
  const entradas: EntradaCierre[] = ((lineas.data ?? []) as unknown as L[])
    .filter((l) => esCajaFuerte(l.account) && (Number(l.cash) || Number(l.usd)))
    .map((l) => ({ fecha: l.closing.closing_date, cliente: l.customer, ars: Number(l.cash) || 0, usd: Number(l.usd) || 0 }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  const saldo = { ARS: 0, USD: 0 };
  const pendiente = { ARS: 0, USD: 0 }; // retiros esperando aprobación
  for (const e of entradas) {
    saldo.ARS += e.ars;
    saldo.USD += e.usd;
  }
  for (const m of movimientos) {
    if (m.status === "APROBADO") saldo[m.currency] += sumaAlSaldo(m.kind) ? m.amount : -m.amount;
    if (m.status === "PENDIENTE" && m.kind === "RETIRO") pendiente[m.currency] += m.amount;
  }
  return {
    movimientos,
    entradas,
    saldo,
    pendiente,
    porRetirar: { ARS: saldo.ARS - pendiente.ARS, USD: saldo.USD - pendiente.USD },
    pendientesAprobar: movimientos.filter((m) => m.status === "PENDIENTE"),
  };
}

export async function contarPendientesCF() {
  const { count } = await db().from("cash_vault_movements").select("id", { count: "exact", head: true }).eq("status", "PENDIENTE");
  return count ?? 0;
}

// traspasos caja fuerte ⇄ caja chica por fecha: entra = vino de la caja fuerte, sale = volvió a la caja fuerte
export type Traspaso = { entra: number; sale: number };
export async function traspasosCajaChica(desde?: string, hasta?: string): Promise<Map<string, Traspaso>> {
  let q = db()
    .from("cash_vault_movements")
    .select("kind, movement_date, amount")
    .in("kind", ["A_CAJA_CHICA", "DE_CAJA_CHICA"])
    .eq("status", "APROBADO");
  if (desde) q = q.gte("movement_date", desde);
  if (hasta) q = q.lte("movement_date", hasta);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const map = new Map<string, Traspaso>();
  for (const m of data ?? []) {
    const t = map.get(m.movement_date) ?? { entra: 0, sale: 0 };
    if (m.kind === "A_CAJA_CHICA") t.entra += Number(m.amount);
    else t.sale += Number(m.amount);
    map.set(m.movement_date, t);
  }
  return map;
}
