import "server-only";
import { db } from "../db";

// Cupo web (lanzamientos): de un producto se publica en Wix como máximo un cupo, solo en UN SKU
// (ej. la landing de Monodosis 1 y 2), aunque en el Depósito haya mucho más (lo demás es para
// la preventa). Los demás SKU de Wix que llevan ese producto (combos, kits, packs) quedan en 0
// mientras el cupo esté activo. Lo vendido por Wix desde que se creó el cupo lo va bajando.
// Se guarda en app_settings ('wix_cupos'); no toca el stock.

export type CupoWeb = {
  product_id: string;
  sku: string; // SKU de Wix que recibe el stock
  cupo: number; // en unidades del producto (ej. pares)
  desde: string; // ISO: se cuenta lo vendido por Wix desde acá
  actor: string;
  updated_at: string;
};

export type CupoVigente = CupoWeb & { vendido: number; restante: number };

const KEY = "wix_cupos";

export async function getCupos(): Promise<CupoWeb[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return ((data?.value as { cupos?: CupoWeb[] } | null)?.cupos ?? []).filter((c) => c && c.product_id && c.sku);
}

export async function guardarCupos(cupos: CupoWeb[], actor: string) {
  const { error } = await db()
    .from("app_settings")
    .upsert({ key: KEY, value: { cupos }, updated_at: new Date().toISOString(), updated_by: actor });
  if (error) throw new Error(error.message);
}

// vendido por Wix desde que se creó el cupo: lo reservado por pedidos hechos desde esa fecha,
// menos lo liberado (cancelados / reembolsados). Pedidos anteriores (ej. en espera) no cuentan.
async function vendidoDesde(c: CupoWeb): Promise<number> {
  const { data, error } = await db()
    .from("reservations")
    .select("quantity, released, order:channel_orders(ordered_at, created_at)")
    .eq("product_id", c.product_id)
    .gte("created_at", c.desde);
  if (error) throw new Error(error.message);
  let total = 0;
  for (const r of (data ?? []) as unknown as { quantity: number; released: number; order: { ordered_at: string | null; created_at: string } | null }[]) {
    const cuando = r.order?.ordered_at ?? r.order?.created_at ?? null;
    if (cuando && cuando < c.desde) continue;
    total += Number(r.quantity) - Number(r.released);
  }
  return Math.max(0, total);
}

export async function getCuposVigentes(): Promise<CupoVigente[]> {
  const cupos = await getCupos();
  return Promise.all(
    cupos.map(async (c) => {
      const vendido = await vendidoDesde(c);
      return { ...c, vendido, restante: Math.max(0, c.cupo - vendido) };
    })
  );
}

// cantidad a publicar de un SKU de Wix teniendo en cuenta los cupos activos
export function aplicarCupos(eq: { external_sku: string; lines: { product_id: string; quantity: number }[] }, base: number, cupos: Map<string, CupoVigente>): number {
  let q = base;
  for (const l of eq.lines) {
    const c = cupos.get(l.product_id);
    if (!c) continue;
    if (eq.external_sku.trim().toUpperCase() !== c.sku.trim().toUpperCase()) return 0; // combos, kits, packs: en 0
    q = Math.min(q, Math.floor(c.restante / Number(l.quantity)));
  }
  return Math.max(0, q);
}

export async function mapaCupos(): Promise<Map<string, CupoVigente>> {
  return new Map((await getCuposVigentes()).map((c) => [c.product_id, c]));
}
