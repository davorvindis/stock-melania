"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { requireSection } from "./auth";
import { BUCKET_EMPLEADOS, calcularTotal, getDocumentosArca, getPersonas, type Persona, type TipoArca } from "./empleados";

function volverConError(path: string, msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
}
function volverOk(path: string, msg: string): never {
  revalidatePath("/empleados", "layout");
  redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}

const uuid = z.string().uuid();
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hoyAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

// montos como se escriben acá: "1.020.736,87" / "1020736.87" / "8500" / "3,3"
function monto(v: FormDataEntryValue | null): number | null | "error" {
  let s = String(v ?? "").replace(/\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.000.000
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : "error";
}

// ── novedades del mes ───────────────────────────────────────────────

export async function guardarNovedades(formData: FormData) {
  const user = await requireSection("empleados");
  const mes = String(formData.get("mes") ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) volverConError("/empleados", "Mes inválido");
  const back = `/empleados?mes=${mes}`;
  const personas = new Map((await getPersonas()).map((p) => [p.id, p]));
  const ids = formData.getAll("persona").map(String);
  const filas = [];
  const fichas: { id: string; patch: Partial<Persona> }[] = [];
  for (const id of ids) {
    const p = personas.get(id);
    if (!uuid.safeParse(id).success || !p) volverConError(back, "Empleado inválido");
    const f = (k: string) => formData.get(`${id}:${k}`);
    const nums: Record<string, number | null> = {};
    for (const k of ["monto", "comisiones", "valor_hora", "aumento", "bono"]) {
      const n = monto(f(k));
      if (n === "error") volverConError(back, `${p.full_name || p.name}: revisá el número de "${k.replace("_", " ")}"`);
      nums[k] = n;
    }
    const horas = Number(f("horas") || 0);
    const minutos = Number(f("minutos") || 0);
    if (!Number.isInteger(horas) || horas < 0 || horas > 744 || !Number.isInteger(minutos) || minutos < 0 || minutos > 59)
      volverConError(back, `${p.full_name || p.name}: revisá las horas trabajadas`);
    const base = {
      base_amount: nums.monto,
      commissions: p.pay_scheme === "FIJO_COMISION" ? nums.comisiones : null,
      minutes_worked: p.pay_scheme === "POR_HORA" && horas * 60 + minutos > 0 ? horas * 60 + minutos : null,
      hourly_rate: p.pay_scheme === "POR_HORA" ? nums.valor_hora : null,
    };
    filas.push({
      employee_id: id,
      period: `${mes}-01`,
      ...base,
      total: calcularTotal(p.pay_scheme, base),
      report_amount: f("informar") === "si",
      raise_pct: nums.aumento || null,
      bonus: nums.bono || null,
      aguinaldo: f("aguinaldo") === "si",
      no_presentismo: f("presentismo") === "si",
      pending: f("pendiente") === "si",
      notes: String(f("notas") ?? "").trim() || null,
      updated_by: user.alias,
      updated_at: new Date().toISOString(),
    });
    // el mes actual (o uno futuro) deja el monto como el vigente de la ficha: el mes siguiente se precarga con eso
    if (`${mes}-01` >= hoyAR().slice(0, 8) + "01") {
      const patch: Partial<Persona> = {};
      if (nums.monto !== null && nums.monto !== p.base_amount) patch.base_amount = nums.monto;
      if (p.pay_scheme === "POR_HORA" && nums.valor_hora !== null && nums.valor_hora !== p.hourly_rate) patch.hourly_rate = nums.valor_hora;
      if (Object.keys(patch).length) fichas.push({ id, patch });
    }
  }
  if (filas.length === 0) volverConError(back, "No hay empleados para ese mes");
  const { error } = await db().from("payroll_entries").upsert(filas, { onConflict: "employee_id,period" });
  if (error) volverConError(back, error.message);
  for (const fi of fichas) await db().from("employees").update(fi.patch).eq("id", fi.id);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "payroll:save", entity: "payroll_entries", entity_id: null, detail: { mes, personas: filas.length },
  });
  volverOk(back, "Novedades guardadas. Abajo está el mensaje listo para copiar.");
}

// ── ficha de cada persona ───────────────────────────────────────────

const fichaSchema = z.object({
  nombre_completo: z.string().trim().min(3, "Escribí el nombre y apellido"),
  nombre: z.string().trim().optional(),
  empleador: z.enum(["MARRUDI", "ECP"]),
  esquema: z.enum(["CONVENIO", "EN_MANO", "FIJO_COMISION", "POR_HORA"]),
  ingreso: fecha.or(z.literal("")).optional(),
  egreso: fecha.or(z.literal("")).optional(),
  orden: z.coerce.number().int().min(0).max(999).default(100),
  notas: z.string().trim().optional(),
});

export async function guardarPersona(formData: FormData) {
  const user = await requireSection("empleados");
  const back = "/empleados/personal";
  const idRaw = String(formData.get("id") ?? "");
  const id = uuid.safeParse(idRaw).success ? idRaw : null;
  const parsed = fichaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) volverConError(back, parsed.error.issues[0].message);
  const d = parsed.data;
  const base = monto(formData.get("monto"));
  const hora = monto(formData.get("valor_hora"));
  if (base === "error" || hora === "error") volverConError(back, "Revisá los montos");
  if (d.ingreso && d.egreso && d.egreso < d.ingreso) volverConError(back, "La fecha de baja no puede ser anterior al ingreso");
  const fila = {
    name: d.nombre || d.nombre_completo.split(/\s+/)[0],
    full_name: d.nombre_completo,
    employer: d.empleador,
    pay_scheme: d.esquema,
    base_amount: base,
    hourly_rate: hora,
    start_date: d.ingreso || null,
    sort_order: d.orden,
    notes: d.notas || null,
    // la baja se maneja con "Dar de baja"; el formulario solo la toca si trae el campo
    ...(formData.has("egreso") ? { end_date: d.egreso || null, active: !(d.egreso && d.egreso < hoyAR()) } : {}),
  };
  const r = id
    ? await db().from("employees").update(fila).eq("id", id).select("id").single()
    : await db().from("employees").insert(fila).select("id").single();
  if (r.error) volverConError(back, r.error.code === "23505" ? `Ya hay alguien con el nombre corto "${fila.name}": poné otro` : r.error.message);
  await db().from("audit_logs").insert({
    actor: user.alias, action: id ? "employee:update" : "employee:create", entity: "employees", entity_id: r.data.id,
    detail: { nombre: fila.full_name, empleador: fila.employer, esquema: fila.pay_scheme, ingreso: fila.start_date },
  });
  volverOk(back, id ? `${fila.full_name} actualizado` : `${fila.full_name} agregado`);
}

// ── baja y documentos de ARCA ───────────────────────────────────────

const MAX_ARCHIVO = 4 * 1024 * 1024;
const TIPOS_ARCHIVO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

// sube el comprobante de ARCA (reemplaza el anterior del mismo tipo); null si no eligió archivo
async function subirArca(id: string, tipo: TipoArca, archivo: FormDataEntryValue | null, back: string): Promise<string | null> {
  if (!(archivo instanceof File) || archivo.size === 0) return null;
  if (archivo.size > MAX_ARCHIVO) volverConError(back, "El archivo no puede superar 4 MB");
  const ext = TIPOS_ARCHIVO[archivo.type];
  if (!ext) volverConError(back, "El archivo tiene que ser PDF o imagen (JPG, PNG, HEIC)");
  const { data: bucket } = await db().storage.getBucket(BUCKET_EMPLEADOS);
  if (!bucket) await db().storage.createBucket(BUCKET_EMPLEADOS, { public: false });
  const anterior = (await getDocumentosArca([id])).get(id)?.[tipo];
  const path = `${id}/ARCA-${tipo}-${new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}.${ext}`;
  const { error } = await db()
    .storage.from(BUCKET_EMPLEADOS)
    .upload(path, Buffer.from(await archivo.arrayBuffer()), { contentType: archivo.type });
  if (error) volverConError(back, `No se pudo subir el archivo: ${error.message}`);
  if (anterior) await db().storage.from(BUCKET_EMPLEADOS).remove([anterior.path]);
  return path;
}

async function persona(id: string, back: string) {
  const { data } = await db().from("employees").select("id, name, full_name, start_date, end_date").eq("id", id).maybeSingle();
  if (!data) volverConError(back, "Empleado inexistente");
  return data;
}

export async function subirDocumentoArca(formData: FormData) {
  const user = await requireSection("empleados");
  const back = "/empleados/personal";
  const id = uuid.safeParse(String(formData.get("id") ?? ""));
  const tipo = String(formData.get("tipo") ?? "");
  if (!id.success || (tipo !== "ALTA" && tipo !== "BAJA")) volverConError(back, "Datos inválidos");
  const p = await persona(id.data, back);
  const path = await subirArca(id.data, tipo, formData.get("archivo"), back);
  if (!path) volverConError(back, "Elegí el archivo de ARCA");
  await db().from("audit_logs").insert({
    actor: user.alias, action: `employee:arca_${tipo.toLowerCase()}`, entity: "employees", entity_id: id.data, detail: { nombre: p.full_name || p.name, path },
  });
  volverOk(back, `${tipo === "ALTA" ? "Alta" : "Baja"} de ARCA de ${p.full_name || p.name} guardada`);
}

// el último día de trabajo: ese mes el mensaje a la contadora avisa la baja y después deja de aparecer
export async function darDeBaja(formData: FormData) {
  const user = await requireSection("empleados");
  const back = "/empleados/personal";
  const id = uuid.safeParse(String(formData.get("id") ?? ""));
  if (!id.success) volverConError(back, "Empleado inválido");
  const ultimo = String(formData.get("ultimo_dia") ?? "");
  if (!fecha.safeParse(ultimo).success) volverConError(back, "Poné el último día de trabajo");
  const p = await persona(id.data, back);
  if (p.start_date && ultimo < p.start_date) volverConError(back, "El último día no puede ser anterior al ingreso");
  const path = await subirArca(id.data, "BAJA", formData.get("archivo"), back);
  const { error } = await db()
    .from("employees")
    .update({ end_date: ultimo, active: !(ultimo < hoyAR()) })
    .eq("id", id.data);
  if (error) volverConError(back, error.message);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "employee:baja", entity: "employees", entity_id: id.data,
    detail: { nombre: p.full_name || p.name, ultimo_dia: ultimo, arca: path },
  });
  volverOk(back, `Baja de ${p.full_name || p.name} cargada: último día ${ultimo.slice(8, 10)}/${ultimo.slice(5, 7)}/${ultimo.slice(0, 4)}`);
}

// por si la baja se cargó por error (los documentos de ARCA quedan)
export async function deshacerBaja(formData: FormData) {
  const user = await requireSection("empleados");
  const back = "/empleados/personal";
  const id = uuid.safeParse(String(formData.get("id") ?? ""));
  if (!id.success) volverConError(back, "Empleado inválido");
  const p = await persona(id.data, back);
  const { error } = await db().from("employees").update({ end_date: null, active: true }).eq("id", id.data);
  if (error) volverConError(back, error.message);
  await db().from("audit_logs").insert({
    actor: user.alias, action: "employee:baja_undo", entity: "employees", entity_id: id.data,
    detail: { nombre: p.full_name || p.name, ultimo_dia_anterior: p.end_date },
  });
  volverOk(back, `Se deshizo la baja de ${p.full_name || p.name}`);
}
