import "server-only";
import { cache } from "react";
import { randomInt } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { db } from "./db";

export type Role = "ADMIN" | "MANAGER" | "OPERATOR" | "VIEWER";

export type Profile = {
  id: string;
  email: string;
  alias: string;
  dni: string | null;
  role: Role;
  permissions: Record<string, boolean>;
  active: boolean;
  must_change_pin: boolean;
  location_id?: string | null;
  location_locked?: boolean;
  birthday?: string | null; // YYYY-MM-DD
};

// ubicación a la que está atado el usuario (solo opera stock desde ahí), o null
export function ubicacionFija(p: Profile): string | null {
  return p.location_locked && p.location_id ? p.location_id : null;
}

// secciones de la app gobernadas por permisos (dashboard siempre accesible)
export const SECTIONS: readonly { key: string; label: string }[] = [
  { key: "stock", label: "Stock" },
  { key: "lotes", label: "Lotes" },
  { key: "ingresos", label: "Ingresos" },
  { key: "movimientos", label: "Movimientos" },
  { key: "ventas", label: "Ventas (reportes)" },
  { key: "forecast", label: "Forecast (gerencia)" },
  { key: "conteos", label: "Conteos" },
  { key: "productos", label: "Productos" },
  { key: "proveedores", label: "Proveedores" },
  { key: "cheques", label: "Cheques" },
  { key: "ubicaciones", label: "Ubicaciones" },
  { key: "auditoria", label: "Auditoría" },
  { key: "configuracion", label: "Configuración" },
  { key: "compras", label: "Órdenes de compra" },
  { key: "costos", label: "Costos" },
  { key: "faltas", label: "Faltas y horas" },
  { key: "vacaciones", label: "Vacaciones" },
  { key: "empleados", label: "Empleados y sueldos" },
  { key: "precios", label: "Historial de precios" },
  { key: "preventa", label: "Preventa" },
  { key: "preventa_consulta", label: "Preventa: solo consulta, sin montos" },
  { key: "wix", label: "Integración y equivalencias Wix" },
  { key: "pedidos", label: "Pedidos Wix" },
  { key: "caja", label: "Cierre de caja" },
];

const ROLE_DEFAULTS: Record<Role, Record<string, boolean>> = {
  ADMIN: {
    stock: true, lotes: true, ingresos: true, movimientos: true, conteos: true,
    productos: true, proveedores: true, ubicaciones: true, auditoria: true, configuracion: true,
    ventas: true, compras: false, costos: false, faltas: false, vacaciones: false, empleados: false, precios: false, preventa: false, wix: true, pedidos: true, caja: false, forecast: false,
  },
  MANAGER: {
    stock: true, lotes: true, ingresos: true, movimientos: true, conteos: true,
    productos: true, proveedores: true, ubicaciones: true, auditoria: true, configuracion: false,
    ventas: true, compras: false, costos: false, faltas: false, vacaciones: false, empleados: false, precios: false, preventa: false, wix: false, pedidos: true, caja: false, forecast: false,
  },
  OPERATOR: {
    stock: true, lotes: true, ingresos: true, movimientos: true, conteos: true,
    productos: true, proveedores: true, ubicaciones: false, auditoria: false, configuracion: false,
    ventas: false, compras: false, costos: false, faltas: false, vacaciones: false, empleados: false, precios: false, preventa: false, wix: false, pedidos: true, caja: false, forecast: false,
  },
  // Observador (asesor externo): ve casi todo, sin datos del personal ni de la caja; no modifica nada
  VIEWER: {
    stock: true, lotes: true, ingresos: true, movimientos: true, conteos: true,
    productos: true, proveedores: true, ubicaciones: true, auditoria: true, configuracion: false,
    ventas: true, compras: true, costos: true, faltas: false, vacaciones: false, empleados: false, precios: true, preventa: true, wix: true, pedidos: true, caja: false, forecast: true,
  },
};

export function soloLectura(p: Pick<Profile, "role">): boolean {
  return p.role === "VIEWER";
}

// ¿el request actual es una acción que cambia datos? (server action: header next-action,
// o envío de formulario sin JS). Las páginas y descargas (GET) no lo son.
async function esAccion(): Promise<boolean> {
  const h = await headers();
  if (h.get("next-action")) return true;
  const ct = h.get("content-type") ?? "";
  return ct.startsWith("multipart/form-data") || ct.startsWith("application/x-www-form-urlencoded");
}

export function can(p: Profile, section: string): boolean {
  if (section === "dashboard") return true;
  if (section === "configuracion" && p.role !== "ADMIN") return false;
  if (section in p.permissions) return !!p.permissions[section];
  return ROLE_DEFAULTS[p.role]?.[section] ?? false;
}

// Preventa: completa (crear, editar, pagos, entregar) o solo consulta (lista y cantidades, sin montos)
export function vePreventa(p: Profile): boolean {
  return can(p, "preventa") || can(p, "preventa_consulta");
}

export function allowedSections(p: Profile): string[] {
  return ["dashboard", ...SECTIONS.filter((s) => can(p, s.key)).map((s) => s.key)];
}

// cliente Supabase Auth atado a las cookies del request (sesión del usuario)
export async function supabaseAuth() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // en Server Components no se pueden escribir cookies; el proxy refresca la sesión
          }
        },
      },
    }
  );
}

// una sola vez por request (layout, página y helpers comparten el resultado).
// La identidad sale del token verificado localmente (getClaims); que el usuario
// siga activo se controla con su perfil.
export const getSessionUser = cache(async (): Promise<Profile | null> => {
  const sb = await supabaseAuth();
  const { data: auth } = await sb.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return null;
  const { data } = await db().from("profiles").select("*").eq("id", id).single();
  if (!data || !data.active) return null;
  return data as Profile;
});

export async function requireUser(): Promise<Profile> {
  const p = await getSessionUser();
  if (!p) redirect("/login");
  if (p.must_change_pin) redirect("/cambiar-pin");
  // Observador: solo lectura. Todas las acciones pasan por acá (requireSection / requireRole),
  // así que se corta antes de tocar cualquier dato.
  if (soloLectura(p) && (await esAccion())) {
    redirect(`/?error=${encodeURIComponent("Tu usuario es de solo lectura: podés ver y descargar, pero no modificar.")}`);
  }
  return p;
}

export async function requireSection(section: string): Promise<Profile> {
  const p = await requireUser();
  if (!can(p, section)) redirect(`/?error=${encodeURIComponent("No tenés permiso para esa sección")}`);
  return p;
}

export async function requireRole(...roles: Role[]): Promise<Profile> {
  const p = await requireUser();
  if (!roles.includes(p.role)) redirect(`/?error=${encodeURIComponent("Acción reservada a otro rol")}`);
  return p;
}

export function generarPin(): string {
  return String(randomInt(0, 1000000)).padStart(6, "0");
}
