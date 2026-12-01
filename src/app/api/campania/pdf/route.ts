import { getSessionUser } from "@/lib/auth";
import { campaniaPorSlug, descargaPdfCampania, getResumenCampania, ultimaCampania, veMontosCampania } from "@/lib/black-friday";
import { armarPdfCampania, nombreArchivoCampania } from "@/lib/pdf-campania";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function logo(req: Request): Promise<Uint8Array | null> {
  try {
    const r = await fetch(new URL("/logo-melania.png", req.url));
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// resumen de un evento especial (?evento=slug; si no, el último) de descuentos en PDF (descarga); la plata solo para Joel y Mel
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || !descargaPdfCampania(user)) return new Response("No autorizado", { status: 401 });
  const slug = new URL(req.url).searchParams.get("evento");
  const c = slug ? campaniaPorSlug(slug) : ultimaCampania();
  if (!c) return new Response("Evento inexistente", { status: 404 });
  const r = await getResumenCampania(c);
  const bytes = await armarPdfCampania(r, veMontosCampania(user), await logo(req));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nombreArchivoCampania(r)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
