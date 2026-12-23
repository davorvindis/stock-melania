import Link from "next/link";
import { can, requireSection } from "@/lib/auth";
import { PestaniasVentas } from "./pestanias";
import { db } from "@/lib/db";
import { getLocations, getProducts } from "@/lib/queries";
import { CANALES, agruparPedidos, getVentas, porPersona, porProducto, rangoMesActual } from "@/lib/ventas";
import { MOVEMENT_LABELS, fmtDate, fmtDateTime, fmtQty } from "@/lib/types";
import { IrAlDetalle } from "@/components/ir-al-detalle";
import { Card, PageTitle, Stat, input, th, td } from "@/components/ui";
import { RangoFechas } from "@/components/rango-fechas";

export const dynamic = "force-dynamic";

type SP = {
  desde?: string;
  hasta?: string;
  persona?: string;
  producto?: string;
  ubicacion?: string;
  canal?: string;
  vista?: string;
};

const VISTAS = [
  ["resumen", "Resumen"],
  ["productos", "Por producto"],
  ["pedidos", "Por pedido"],
] as const;

// las ventas que entran solas desde Wix (POS del Store y web) quedan a nombre de "wix"
const ACTOR_WIX = "wix";
const nombrePersona = (a: string | null) => (a === ACTOR_WIX ? "Wix (POS del Store y web)" : (a ?? "—"));

const canalClass = (t: string) =>
  t === "WHOLESALE_SALE" ? "bg-violet-100 text-violet-800" : t === "SALE" ? "bg-blush-100 text-rose-deeper" : "bg-stone-200 text-stone-700";

export default async function Ventas({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireSection("ventas");
  const sp = await searchParams;
  const def = rangoMesActual();
  const f = { ...sp, desde: sp.desde ?? def.desde, hasta: sp.hasta ?? def.hasta };
  const vista = VISTAS.some(([v]) => v === sp.vista) ? sp.vista! : "resumen";

  // se leen siempre todos los canales: las tarjetas muestran el total de cada uno aunque se mire uno solo
  const [ventas, otras, productos, ubicaciones, { data: perfiles }] = await Promise.all([
    getVentas({ ...f, canal: "" }),
    getVentas({ ...f, canal: "otras" }),
    getProducts(),
    getLocations(),
    db().from("profiles").select("alias").order("alias"),
  ]);
  const canal = sp.canal && sp.canal in CANALES ? sp.canal : "";
  const lineas = canal === "otras" ? otras : ventas.filter((l) => CANALES[canal].tipos.includes(l.type));
  const pedidos = agruparPedidos(lineas);
  const prods = porProducto(lineas);
  const prodsVentas = porProducto(ventas);
  const pedidosVentas = agruparPedidos(ventas);
  const personas = porPersona(pedidos);
  const uMin = prodsVentas.reduce((s, p) => s + p.minorista, 0);
  const uMay = prodsVentas.reduce((s, p) => s + p.mayorista, 0);
  const uOtras = porProducto(otras).reduce((s, p) => s + p.otras, 0);
  const pMin = pedidosVentas.filter((p) => p.tipo === "SALE").length;
  const pMay = pedidosVentas.filter((p) => p.tipo === "WHOLESALE_SALE").length;

  const qs = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...extra })) if (v) params.set(k, v);
    return `?${params.toString()}`;
  };
  const exportQs = qs({ vista: undefined });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <PageTitle>Ventas</PageTitle>
        <a
          href={`/api/export/ventas${exportQs}`}
          className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-rose-deep hover:border-blush"
        >
          Descargar Excel
        </a>
      </div>
      <PestaniasVentas activa="/ventas" forecast={can(user, "forecast")} />

      <form method="get" className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input type="hidden" name="vista" value={vista} />
        <RangoFechas desde={f.desde} hasta={f.hasta} className="sm:col-span-2 lg:col-span-5" />
        <select name="canal" defaultValue={sp.canal ?? ""} aria-label="Canal" className={input}>
          {Object.entries(CANALES).map(([v, c]) => (
            <option key={v} value={v}>
              {c.label}
            </option>
          ))}
        </select>
        <select name="persona" defaultValue={sp.persona ?? ""} aria-label="Persona" className={input}>
          <option value="">Todas las personas</option>
          <option value={ACTOR_WIX}>{nombrePersona(ACTOR_WIX)}</option>
          {(perfiles ?? []).filter((p) => p.alias !== ACTOR_WIX).map((p) => (
            <option key={p.alias} value={p.alias}>
              {p.alias}
            </option>
          ))}
        </select>
        <select name="ubicacion" defaultValue={sp.ubicacion ?? ""} aria-label="Ubicación" className={input}>
          <option value="">Todas las ubicaciones</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select name="producto" defaultValue={sp.producto ?? ""} aria-label="Producto" className={input}>
          <option value="">Todos los productos</option>
          {productos
            .filter((p) => p.active)
            .sort((a, b) => a.name.localeCompare(b.name, "es"))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
        <button type="submit" className="rounded-lg bg-rose-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper">
          Ver
        </button>
      </form>
      <p className="mb-4 text-sm text-soft">
        Del {fmtDate(f.desde)} al {fmtDate(f.hasta)}
        {sp.persona ? ` · ${nombrePersona(sp.persona)}` : ""} · las ventas revertidas no se cuentan ·{" "}
        <Link href="/ventas" className="font-medium text-rose-deep hover:underline">
          Este mes
        </Link>
      </p>

      {sp.persona && sp.persona !== ACTOR_WIX && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Ojo: las ventas del <b>POS del Store</b> y de la <b>web</b> las registra Wix sola, a nombre de “{nombrePersona(ACTOR_WIX)}”, no de quien
          vendió. Filtrando por {sp.persona} solo ves lo que cargó a mano.{" "}
          <Link href={`/ventas${qs({ persona: undefined })}`} className="font-semibold underline">
            Ver con todas las personas
          </Link>
          {!sp.ubicacion && ubicaciones.some((u) => u.name === "Store") && (
            <>
              {" · "}
              <Link
                href={`/ventas${qs({ persona: undefined, ubicacion: ubicaciones.find((u) => u.name === "Store")!.id })}`}
                className="font-semibold underline"
              >
                Ver todo lo vendido en el Store
              </Link>
            </>
          )}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat chico label="Minorista" value={`${fmtQty(uMin)} u.`} hint={`${pMin} pedido(s)`} href={`/ventas${qs({ canal: "minorista", vista: "pedidos" })}#detalle`} activa={canal === "minorista"} />
        <Stat chico label="Mayorista" value={`${fmtQty(uMay)} u.`} hint={`${pMay} pedido(s)`} href={`/ventas${qs({ canal: "mayorista", vista: "pedidos" })}#detalle`} activa={canal === "mayorista"} />
        <Stat
          chico
          label="Total vendido"
          value={`${fmtQty(uMin + uMay)} u.`}
          hint={`${prodsVentas.length} producto(s) distintos`}
          href={`/ventas${qs({ canal: undefined, vista: "productos" })}#detalle`}
          activa={!canal && vista === "productos"}
        />
        <Stat chico label="Otras salidas" value={`${fmtQty(uOtras)} u.`} hint="regalo, muestra, uso interno" href={`/ventas${qs({ canal: "otras", vista: "pedidos" })}#detalle`} activa={canal === "otras"} />
      </div>

      <div id="detalle" className="mb-4 inline-flex scroll-mt-4 rounded-lg border border-line bg-white p-1 text-sm">
        {VISTAS.map(([v, l]) => (
          <Link
            key={v}
            href={`/ventas${qs({ vista: v })}`}
            className={`rounded-md px-3 py-1.5 font-medium ${vista === v ? "bg-rose-deep text-white" : "text-soft hover:text-ink"}`}
          >
            {l}
          </Link>
        ))}
      </div>

      {canal && (
        <p className="mb-3 text-sm text-soft">
          Mostrando: <b className="text-ink">{CANALES[canal].label}</b> ·{" "}
          <Link href={`/ventas${qs({ canal: undefined })}`} className="font-medium text-rose-deep hover:underline">
            Ver minorista y mayorista
          </Link>
        </p>
      )}

      {lineas.length === 0 && (
        <Card>
          <p className="text-sm text-soft">No hay ventas con estos filtros.</p>
        </Card>
      )}

      {lineas.length > 0 && vista === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="mb-2 font-semibold">Por persona</h2>
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Persona</th>
                  <th className={th}>Pedidos</th>
                  <th className={th}>Minorista</th>
                  <th className={th}>Mayorista</th>
                  <th className={th}>Total u.</th>
                </tr>
              </thead>
              <tbody>
                {personas.map((r) => (
                  <tr key={r.persona} className="border-b border-blush-100">
                    <td className={td}>
                      <Link href={`/ventas${qs({ persona: r.persona, vista: "pedidos" })}`} className="font-medium hover:text-rose-deep hover:underline">
                        {nombrePersona(r.persona)}
                      </Link>
                    </td>
                    <td className={td}>{r.pedidos}</td>
                    <td className={td}>{fmtQty(r.minorista)}</td>
                    <td className={td}>{fmtQty(r.mayorista)}</td>
                    <td className={`${td} font-semibold`}>{fmtQty(r.unidades)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card>
            <h2 className="mb-2 font-semibold">Los 10 más vendidos</h2>
            <ol className="space-y-1.5 text-sm">
              {prods.slice(0, 10).map((p, i) => (
                <li key={p.id} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">
                    <span className="text-soft">{i + 1}.</span> {p.name}
                  </span>
                  <span className="shrink-0 font-semibold">{fmtQty(p.total)}</span>
                </li>
              ))}
            </ol>
            <Link href={`/ventas${qs({ vista: "productos" })}`} className="mt-3 inline-block text-sm font-medium text-rose-deep hover:underline">
              Ver todos los productos →
            </Link>
          </Card>
        </div>
      )}

      {lineas.length > 0 && vista === "productos" && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Producto</th>
                  <th className={th}>SKU</th>
                  <th className={th}>Minorista</th>
                  <th className={th}>Mayorista</th>
                  {canal === "otras" && <th className={th}>Otras salidas</th>}
                  <th className={th}>Total</th>
                </tr>
              </thead>
              <tbody>
                {prods.map((p) => (
                  <tr key={p.id} className="border-b border-blush-100">
                    <td className={td}>
                      <Link href={`/ventas${qs({ producto: p.id, vista: "pedidos" })}`} className="hover:text-rose-deep hover:underline">
                        {p.name}
                      </Link>
                    </td>
                    <td className={`${td} font-mono text-xs text-soft`}>{p.sku}</td>
                    <td className={td}>{p.minorista ? fmtQty(p.minorista) : "—"}</td>
                    <td className={td}>{p.mayorista ? fmtQty(p.mayorista) : "—"}</td>
                    {canal === "otras" && <td className={td}>{p.otras ? fmtQty(p.otras) : "—"}</td>}
                    <td className={`${td} font-semibold`}>
                      {fmtQty(p.total)} <span className="text-xs font-normal text-soft">{p.unit}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {lineas.length > 0 && vista === "pedidos" && (
        <div className="space-y-2">
          {pedidos.map((p) => (
            <details key={p.key} className="rounded-xl border border-line bg-white p-3">
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${canalClass(p.tipo)}`}>
                      {MOVEMENT_LABELS[p.tipo] ?? p.tipo}
                    </span>
                    <span className="font-semibold">{p.numero ?? "Sin N° de pedido"}</span>
                    <span className="text-sm text-soft">
                      {fmtDateTime(p.fecha)} · {nombrePersona(p.actor)} · {p.ubicacion ?? "—"}
                    </span>
                  </div>
                  <span className="text-sm">
                    <b>{fmtQty(p.unidades)} u.</b> · {p.lineas.length} producto(s) <span className="text-rose-deep">▾</span>
                  </span>
                </div>
                {p.notas && <p className="mt-1 whitespace-pre-line text-sm text-soft">📝 {p.notas}</p>}
              </summary>
              <ul className="mt-3 divide-y divide-blush-100 border-t border-blush-100 text-sm">
                {p.lineas.map((l) => (
                  <li key={l.id} className="flex justify-between gap-2 py-1.5">
                    <span>
                      {l.product.name}
                      {l.lot ? <span className="text-soft"> · lote {l.lot.code}</span> : null}
                    </span>
                    <span className="shrink-0 font-medium">
                      {fmtQty(l.quantity)} {l.product.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
      <IrAlDetalle />
    </div>
  );
}
