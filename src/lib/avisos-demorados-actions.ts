"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { requireSection } from "./auth";
import { ACCION_VISTO } from "./avisos-demorados";

// "Entendido": queda registrado quién vio el aviso de cada pedido demorado (hoy no vuelve a salir)
export async function confirmarAvisoDemorados(formData: FormData) {
  const user = await requireSection("pedidos");
  const ids = z.array(z.string().uuid()).min(1).max(500).safeParse(formData.getAll("id").map(String));
  if (!ids.success) redirect("/pedidos");
  await db()
    .from("audit_logs")
    .insert(ids.data.map((id) => ({ actor: user.alias, action: ACCION_VISTO, entity: "channel_orders", entity_id: id, detail: {} })));
  revalidatePath("/", "layout");
  redirect(ids.data.length === 1 ? `/pedidos/${ids.data[0]}` : "/pedidos?estado=pendientes");
}
