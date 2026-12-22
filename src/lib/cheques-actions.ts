"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { requireSection } from "./auth";
import { mismaFechaEnMeses, sumarDias } from "./cheques";
import { can } from "./auth";

const BASE = "/cheques";

function volver(back: string, tipo: "ok" | "error", msg: string): never {
  // se vuelve a Cheques o a la orden de compra desde donde se cargó
  const destino = back.startsWith(BASE) || /^\/compras\/[0-9a-f-]{36}$/i.test(back) ? back : BASE;
  revalidatePath(BASE);
  revalidatePath("/compras", "layout");
  redirect(`${destino}${destino.includes("?") ? "&" : "?"}${tipo}=${encodeURIComponent(msg)}`);
}

// % pagado de una orden de compra según sus cheques: pagados / no anulados. Si la orden ya no tiene
// cheques vivos, el % queda como estaba (puede haberse pagado por otro medio).
async function actualizarPagoOrden(ordenId: string | null | undefined) {
  if (!ordenId) return;
  const { data } = await db().from("cheques").select("amount, status").eq("purchase_order_id", ordenId).neq("status", "ANULADO");
  const vivos = (data ?? []).filter((c) => c.status !== "PROPUESTO");
  const base = vivos.reduce((s, c) => s + Number(c.amount), 0);
  if (!(base > 0)) return;
  const pagado = vivos.filter((c) => c.status === "PAGADO").reduce((s, c) => s + Number(c.amount), 0);
  await db()
    .from("purchase_orders")
    .update({ paid_pct: Math.round((pagado / base) * 10000) / 100, updated_at: new Date().toISOString() })
    .eq("id", ordenId);
}

// importe en formato argentino: "14.487.330,50" o "14487330.5"
function leerImporte(v: FormDataEntryValue | null): number {
  let s = String(v ?? "").trim().replace(/\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

const datosSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Falta la fecha de vencimiento"),
  proveedor: z.string().trim(),
  beneficiario: z.string().trim().optional(),
  concepto: z.string().trim().min(2, "Falta el concepto"),
  estado: z.enum(["PENDIENTE", "PROPUESTO", "PAGADO", "ANULADO"]),
  banco: z.string().trim().optional(),
  numero: z.string().trim().optional(),
  notas: z.string().trim().optional(),
});

async function leerDatos(formData: FormData, back: string) {
  const p = datosSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) volver(back, "error", p.error.issues[0].message);
  const d = p.data;
  const importe = leerImporte(formData.get("importe"));
  if (!(importe > 0)) volver(back, "error", "El importe tiene que ser mayor a 0");
  let supplier_id: string | null = null;
  let payee: string | null = null;
  if (d.proveedor && d.proveedor !== "otro") {
    if (!z.string().uuid().safeParse(d.proveedor).success) volver(back, "error", "Proveedor inválido");
    const { data } = await db().from("suppliers").select("id").eq("id", d.proveedor).maybeSingle();
    if (!data) volver(back, "error", "Proveedor inexistente");
    supplier_id = d.proveedor;
  } else {
    payee = d.beneficiario || null;
    if (!payee) volver(back, "error", "Elegí el proveedor o escribí a quién es el cheque");
  }
  return {
    due_date: d.fecha,
    supplier_id,
    payee,
    concept: d.concepto,
    amount: importe,
    status: d.estado,
    bank: d.banco || null,
    number: d.numero || null,
    notes: d.notas || null,
  };
}

export async function crearCheque(formData: FormData) {
  const user = await requireSection("cheques");
  const back = String(formData.get("back") ?? BASE);
  const datos = await leerDatos(formData, back);
  if (datos.status === "ANULADO") volver(back, "error", "Un cheque nuevo no puede estar anulado");
  const cantidad = Math.trunc(Number(formData.get("cantidad") ?? 1));
  if (!(cantidad >= 1 && cantidad <= 24)) volver(back, "error", "La cantidad de cheques va de 1 a 24");

  const filas = Array.from({ length: cantidad }, (_, i) => ({
    ...datos,
    due_date: mismaFechaEnMeses(datos.due_date, i),
    // si son varios, cada uno lleva su cuota en el concepto
    concept: cantidad > 1 ? `${datos.concept} (${i + 1}/${cantidad})` : datos.concept,
    paid_at: datos.status === "PAGADO" ? new Date().toISOString() : null,
    created_by: user.alias,
  }));
  const { data, error } = await db().from("cheques").insert(filas).select("id");
  if (error) volver(back, "error", error.message);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "cheque:create", entity: "cheques", entity_id: data?.[0]?.id ?? null,
    detail: { cantidad, desde: datos.due_date, concepto: datos.concept, importe: datos.amount, estado: datos.status },
  });
  volver(back, "ok", cantidad > 1 ? `${cantidad} cheques cargados, uno por mes.` : "Cheque cargado.");
}

export async function editarCheque(formData: FormData) {
  const user = await requireSection("cheques");
  const back = String(formData.get("back") ?? BASE);
  const id = String(formData.get("id") ?? "");
  if (!z.string().uuid().safeParse(id).success) volver(back, "error", "Cheque inválido");
  const antes = await db().from("cheques").select("*").eq("id", id).maybeSingle();
  if (!antes.data) volver(back, "error", "Cheque inexistente");
  const datos = await leerDatos(formData, back);
  const paid_at =
    datos.status === "PAGADO" ? (antes.data.paid_at ?? new Date().toISOString()) : null;
  const { error } = await db()
    .from("cheques")
    .update({ ...datos, paid_at, updated_by: user.alias, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) volver(back, "error", error.message);
  await actualizarPagoOrden(antes.data.purchase_order_id as string | null);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "cheque:update", entity: "cheques", entity_id: id,
    detail: {
      antes: { fecha: antes.data.due_date, importe: Number(antes.data.amount), estado: antes.data.status, concepto: antes.data.concept },
      despues: { fecha: datos.due_date, importe: datos.amount, estado: datos.status, concepto: datos.concept },
    },
  });
  volver(back.replace(/[?&]editar=[^&]*/, ""), "ok", "Cheque actualizado.");
}

// botones rápidos: Pagado (se debitó), Anular, Volver a pendiente
export async function cambiarEstadoCheque(formData: FormData) {
  const user = await requireSection("cheques");
  const back = String(formData.get("back") ?? BASE);
  const id = String(formData.get("id") ?? "");
  const estado = String(formData.get("estado") ?? "");
  if (!z.string().uuid().safeParse(id).success) volver(back, "error", "Cheque inválido");
  if (!["PENDIENTE", "PAGADO", "ANULADO"].includes(estado)) volver(back, "error", "Estado inválido");
  const motivo = String(formData.get("motivo") ?? "").trim();
  if (estado === "ANULADO" && motivo.length < 3) volver(back, "error", "Contá por qué se anula el cheque");
  const antes = await db().from("cheques").select("status, notes, purchase_order_id").eq("id", id).maybeSingle();
  if (!antes.data) volver(back, "error", "Cheque inexistente");
  const notes =
    estado === "ANULADO" ? [antes.data.notes, `Anulado: ${motivo}`].filter(Boolean).join(" · ") : antes.data.notes;
  const { error } = await db()
    .from("cheques")
    .update({
      status: estado,
      notes,
      paid_at: estado === "PAGADO" ? new Date().toISOString() : null,
      updated_by: user.alias,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) volver(back, "error", error.message);
  await actualizarPagoOrden(antes.data.purchase_order_id as string | null);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "cheque:status", entity: "cheques", entity_id: id,
    detail: { antes: antes.data.status, despues: estado, motivo: motivo || null },
  });
  const msg = { PAGADO: "Marcado como pagado.", ANULADO: "Cheque anulado (no cuenta en los totales).", PENDIENTE: "Volvió a pendiente." }[estado];
  volver(back, "ok", msg ?? "Listo.");
}

// cheques que pagan una orden de compra (desde la orden): uno por renglón con días desde una fecha
export async function crearChequesOrden(formData: FormData) {
  const user = await requireSection("cheques");
  const ordenId = String(formData.get("orden") ?? "");
  if (!z.string().uuid().safeParse(ordenId).success) volver(BASE, "error", "Orden inválida");
  const back = `/compras/${ordenId}`;
  if (!can(user, "compras")) volver(back, "error", "No tenés acceso a órdenes de compra");
  const { data: orden } = await db()
    .from("purchase_orders")
    .select("id, supplier_id, order_date, supplier:suppliers(name), lines:purchase_order_lines(description, position)")
    .eq("id", ordenId)
    .maybeSingle();
  if (!orden) volver(BASE, "error", "Orden inexistente");
  const desde = String(formData.get("desde") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) volver(back, "error", "Falta la fecha desde la que se cuentan los días");
  const estado = String(formData.get("estado") ?? "PENDIENTE");
  if (!["PENDIENTE", "PROPUESTO", "PAGADO"].includes(estado)) volver(back, "error", "Estado inválido");
  const banco = String(formData.get("banco") ?? "").trim() || null;
  const renglones: { dias: number; importe: number; numero: string | null }[] = [];
  for (let i = 0; i < 6; i++) {
    const diasTxt = String(formData.get(`dias_${i}`) ?? "").trim();
    const impTxt = String(formData.get(`importe_${i}`) ?? "").trim();
    if (!impTxt) continue; // sin importe no hay cheque (los días pueden venir precargados)
    const dias = Number(diasTxt);
    const importe = leerImporte(impTxt);
    if (!(Number.isInteger(dias) && dias >= 0 && dias <= 365)) volver(back, "error", `Cheque ${i + 1}: los días van de 0 a 365`);
    if (!(importe > 0)) volver(back, "error", `Cheque ${i + 1}: falta el importe`);
    renglones.push({ dias, importe, numero: String(formData.get(`numero_${i}`) ?? "").trim() || null });
  }
  if (!renglones.length) volver(back, "error", "Cargá al menos un cheque (días e importe)");
  const lineas = ((orden.lines ?? []) as { description: string; position: number }[]).sort((a, b) => a.position - b.position);
  const base = String(formData.get("concepto") ?? "").trim() || `OC ${lineas[0]?.description ?? (orden.supplier as unknown as { name: string } | null)?.name ?? ""}`;
  const n = renglones.length;
  const filas = renglones.map((r, i) => ({
    due_date: sumarDias(desde, r.dias),
    supplier_id: orden.supplier_id,
    payee: null,
    concept: n > 1 ? `${base} (${i + 1}/${n} · ${r.dias} días)` : base,
    amount: r.importe,
    status: estado,
    bank: banco,
    number: r.numero,
    notes: null,
    paid_at: estado === "PAGADO" ? new Date().toISOString() : null,
    purchase_order_id: ordenId,
    created_by: user.alias,
  }));
  const { data, error } = await db().from("cheques").insert(filas).select("id");
  if (error) volver(back, "error", error.message);
  await actualizarPagoOrden(ordenId);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "cheque:create", entity: "cheques", entity_id: data?.[0]?.id ?? null,
    detail: { orden: ordenId, cantidad: n, desde, dias: renglones.map((r) => r.dias), importes: renglones.map((r) => r.importe), estado },
  });
  volver(back, "ok", `${n} cheque(s) cargados y vinculados a la orden. Están también en Cheques.`);
}
