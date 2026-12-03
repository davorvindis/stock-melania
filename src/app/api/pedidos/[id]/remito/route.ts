import { can, getSessionUser } from "@/lib/auth";
import { datosRemito } from "@/lib/remito-datos";
import { armarRemito, nombreArchivoRemito } from "@/lib/remito-pedido";

export const dynamic = "force-dynamic";

async function logo(req: Request): Promise<Uint8Array | null> {
  try {
    const r = await fetch(new URL("/logo-melania.png", req.url));
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// remito del pedido en PDF para poner en la caja: lo armado + lo entregado por preventa con el mismo N°
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !can(user, "pedidos")) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Inválido", { status: 400 });
  const datos = await datosRemito(id);
  if (!datos) return new Response("Pedido inexistente", { status: 404 });
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const bytes = await armarRemito(datos, await logo(req), hoy);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoRemito(datos)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
