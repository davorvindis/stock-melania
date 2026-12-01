import { can, getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { BUCKET_EMPLEADOS, getDocumentosArca } from "@/lib/empleados";

export const dynamic = "force-dynamic";

// muestra el alta o la baja de ARCA de un empleado (?id=...&tipo=ALTA|BAJA), solo quien ve Empleados
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || !can(user, "empleados")) return new Response("No autorizado", { status: 401 });
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const tipo = u.searchParams.get("tipo");
  if (!/^[0-9a-f-]{36}$/i.test(id) || (tipo !== "ALTA" && tipo !== "BAJA")) return new Response("Inválido", { status: 400 });
  const doc = (await getDocumentosArca([id])).get(id)?.[tipo];
  if (!doc) return new Response("No hay archivo", { status: 404 });
  const { data, error } = await db().storage.from(BUCKET_EMPLEADOS).download(doc.path);
  if (error || !data) return new Response("No se encontró el archivo", { status: 404 });
  const ext = doc.path.split(".").pop();
  return new Response(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "Content-Type": data.type || "application/octet-stream",
      "Content-Disposition": `inline; filename="ARCA-${tipo.toLowerCase()}.${ext}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
