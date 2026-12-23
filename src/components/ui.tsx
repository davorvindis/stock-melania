import Link from "next/link";

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div
      className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
        error
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {error ?? ok}
    </div>
  );
}

export function PageTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="mb-4 font-display text-4xl leading-none tracking-wide text-ink">{children}</h1>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-line bg-white p-4 ${className}`}>{children}</div>
  );
}

// tarjeta de número; con href, toda la tarjeta es un link al detalle de lo que cuenta
// tarjeta de resumen. Con href, toda la tarjeta abre el detalle de lo que cuenta.
// tono: color del número · chico: número más chico (fechas, montos) · activa: es el detalle que se está mirando
export function Stat({
  label,
  value,
  alert = false,
  tono,
  hint,
  href,
  chico = false,
  activa = false,
}: {
  label: string;
  value: string | number;
  alert?: boolean;
  tono?: string;
  hint?: string;
  href?: string;
  chico?: boolean;
  activa?: boolean;
}) {
  const contenido = (
    <>
      <div className="text-sm text-soft">{label}</div>
      <div
        className={`mt-1 font-display ${chico ? "text-3xl sm:text-4xl" : "text-5xl"} leading-none ${tono ?? (alert ? "text-red-700" : "text-ink")}`}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-soft">{hint}</div>}
      {href && <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>}
    </>
  );
  if (!href) return <Card>{contenido}</Card>;
  return (
    <a href={href} className={`block rounded-xl border bg-white p-4 transition hover:border-blush hover:shadow-sm ${activa ? "border-rose-deep ring-1 ring-rose-deep" : "border-line"}`}>
      {contenido}
    </a>
  );
}

export const input =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base focus:border-blush focus:outline-none focus:ring-2 focus:ring-blush-100";
export const label = "block text-sm font-medium text-ink mb-1";
export const button =
  "rounded-lg bg-rose-deep px-6 py-3 text-base font-semibold text-white hover:bg-rose-deeper active:bg-rose-deeper disabled:opacity-50";
export const th = "px-3 py-2 text-left text-xs font-semibold text-soft";
export const td = "px-3 py-2 text-sm";

export type SortParams = { sort?: string; dir?: string } & Record<string, string | undefined>;

// cabecera ordenable: click alterna asc/desc conservando búsqueda y filtros
export function SortTh({
  col,
  sp,
  path,
  children,
}: {
  col: string;
  sp: SortParams;
  path: string;
  children: React.ReactNode;
}) {
  const active = sp.sort === col;
  const nextDir = active && sp.dir !== "desc" ? "desc" : "asc";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (v && k !== "sort" && k !== "dir" && k !== "ok" && k !== "error") params.set(k, v);
  }
  params.set("sort", col);
  params.set("dir", nextDir);
  return (
    <th className={th}>
      <Link href={`${path}?${params.toString()}`} className="hover:text-rose-deep">
        {children}
        <span className="ml-0.5">{active ? (sp.dir === "desc" ? "▾" : "▴") : ""}</span>
      </Link>
    </th>
  );
}

export function cmp(a: unknown, b: unknown, dir: string | undefined): number {
  const m = dir === "desc" ? -1 : 1;
  if (typeof a === "number" && typeof b === "number") return (a - b) * m;
  return String(a ?? "").localeCompare(String(b ?? ""), "es") * m;
}
