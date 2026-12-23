import { can, getSessionUser } from "@/lib/auth";
import { getOrden } from "@/lib/compras";
import { db } from "@/lib/db";
import { armarOrdenPdf, nombreArchivoOrden, type DatosOrdenPdf } from "@/lib/orden-compra-pdf";

export const dynamic = "force-dynamic";

async function logo(req: Request): Promise<Uint8Array | null> {
  try {
    const r = await fetch(new URL("/logo-melania.png", req.url));
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// orden de compra en PDF para el proveedor. POST porque lleva el texto de observaciones; no guarda nada.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !can(user, "compras")) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Inválido", { status: 400 });
  const datos = (await req.json().catch(() => ({}))) as { precios?: unknown; entrega?: unknown; observaciones?: unknown };
  const orden = await getOrden(id);
  if (!orden) return new Response("Orden inexistente", { status: 404 });
  if (orden.status === "CANCELADA") return new Response("La orden está cancelada", { status: 409 });
  const prov = await db().from("suppliers").select("name, legal_name, cuit, contact, email").eq("id", orden.supplier.id).single();
  if (prov.error) return new Response("No se pudo leer el proveedor", { status: 500 });
  const bytes = await armarOrdenPdf(
    { ...orden, supplier: prov.data as DatosOrdenPdf["supplier"] },
    {
      precios: datos.precios === true,
      entrega: typeof datos.entrega === "string" ? datos.entrega.slice(0, 300) : "",
      observaciones: typeof datos.observaciones === "string" ? datos.observaciones.slice(0, 2000) : "",
    },
    await logo(req)
  );
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoOrden(orden)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
