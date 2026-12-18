import { can, requireSection } from "@/lib/auth";
import Link from "next/link";
import { getEstadoWixStock, getReservados, getReservadosPreventa, type EstadoWixStock } from "@/lib/wix/queries";
import { enCajaCerrada, filtrarBalances, getBalances, getBalancesAt, getLocations, getProducts, getSeparables, isAvailable, TIPOS_PRODUCTO_LABEL, UBICACION_LABS, UBICACION_VENTA, type BalanceRow, type Separable } from "@/lib/queries";
import { ajustarStock, cambiarCajaLote, separarProducto } from "@/lib/actions";
import { LOT_STATUS_LABELS, fmtQty, fmtDate } from "@/lib/types";
import { Card, Flash, PageTitle, SortTh, cmp, td, th, input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export const dynamic = "force-dynamic";

// ajuste directo: fija la cantidad real; la diferencia queda como movimiento de ajuste
function AjusteForm({ b, compact = false }: { b: BalanceRow; compact?: boolean }) {
  return (
    <details className={compact ? "mt-2" : ""}>
      <summary className="cursor-pointer py-1 text-xs font-medium text-rose-deep hover:underline">
        Ajustar
      </summary>
      <form
        action={ajustarStock}
        className={compact ? "mt-2 space-y-2" : "mt-2 flex flex-wrap items-center gap-2"}
      >
        <input type="hidden" name="renglon" value={`${b.product.id}|${b.lot?.id ?? ""}|${b.location.id}`} />
        <input
          type="number"
          name="cantidad_nueva"
          min="0"
          step="any"
          defaultValue={Number(b.quantity)}
          required
          aria-label="Cantidad real"
          className={`rounded-lg border border-line px-3 py-2 text-sm ${compact ? "w-full" : "w-24"}`}
        />
        <input
          type="text"
          name="motivo"
          placeholder="Motivo del ajuste"
          required
          className={`rounded-lg border border-line px-3 py-2 text-sm ${compact ? "w-full" : "w-44"}`}
        />
        <SubmitButton
          className={`rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white ${compact ? "w-full" : ""}`}
        >
          Confirmar
        </SubmitButton>
      </form>
    </details>
  );
}

type Ubicacion = { id: string; name: string };

// producto en 0: no tiene renglón, así que el ajuste pide la ubicación
function AjusteSinStock({ productId, ubicaciones }: { productId: string; ubicaciones: Ubicacion[] }) {
  return (
    <details>
      <summary className="cursor-pointer py-1 text-xs font-medium text-rose-deep hover:underline">
        Cargar cantidad
      </summary>
      <form action={ajustarStock} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="renglon" value={`${productId}||`} />
        <input
          type="number"
          name="cantidad_nueva"
          min="0.001"
          step="any"
          required
          placeholder="Cantidad"
          aria-label="Cantidad real"
          className="w-28 rounded-lg border border-line px-3 py-2 text-sm"
        />
        <select
          name="ubicacion"
          required
          aria-label="Ubicación"
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm"
        >
          <option value="">Ubicación…</option>
          {ubicaciones.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          name="motivo"
          placeholder="Motivo del ajuste"
          required
          className="w-44 rounded-lg border border-line px-3 py-2 text-sm"
        />
        <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white">
          Confirmar
        </SubmitButton>
      </form>
    </details>
  );
}

// caja cerrada → abrirla deja el lote disponible para vender
function AbrirCaja({ lotId }: { lotId: string }) {
  return (
    <form action={cambiarCajaLote} className="inline">
      <input type="hidden" name="lote" value={lotId} />
      <input type="hidden" name="volver" value="/stock" />
      <SubmitButton className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700">
        Abrir caja
      </SubmitButton>
    </form>
  );
}

function LotBadge({ b }: { b: BalanceRow }) {
  if (!b.lot) return <span>—</span>;
  if (b.lot.sealed && b.lot.status === "ACTIVE")
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">🔒 Caja cerrada</span>;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        b.lot.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
      }`}
    >
      {LOT_STATUS_LABELS[b.lot.status]}
    </span>
  );
}

type LoteChip = { id: string | null; code: string | null; qty: number; vence: string | null; cerrado: boolean };

function LotesChips({
  lotes,
  asignarHref,
  puedeAbrir = false,
}: {
  lotes: LoteChip[];
  asignarHref?: string;
  puedeAbrir?: boolean;
}) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {lotes.map((l) =>
        l.cerrado ? (
          <span
            key={l.id ?? "sin"}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 py-0.5 pl-2 pr-0.5 text-xs text-amber-900"
            title="No se puede vender hasta abrir la caja"
          >
            🔒 {l.code}: <b>{fmtQty(l.qty)}</b> en caja cerrada
            {l.vence ? ` · ${fmtDate(l.vence)}` : ""}
            {puedeAbrir && l.id && <AbrirCaja lotId={l.id} />}
          </span>
        ) : (
          <span
            key={l.id ?? "sin"}
            className={`rounded-full px-2 py-0.5 text-xs ${l.code ? "bg-blush-100 text-rose-deeper" : "bg-amber-50 text-amber-800"}`}
            title={l.vence ? `Vence ${fmtDate(l.vence)}` : undefined}
          >
            {l.code ?? "Sin lote"}: <b>{fmtQty(l.qty)}</b>
            {l.vence ? ` · ${fmtDate(l.vence)}` : ""}
          </span>
        )
      )}
      {asignarHref && lotes.some((l) => !l.code) && (
        <Link href={asignarHref} className="text-xs font-medium text-rose-deep hover:underline">
          Asignar lote →
        </Link>
      )}
    </div>
  );
}

// desglose por lote y ubicación dentro de la vista por producto
function DetalleFilas({
  filas,
  puedeAjustar,
  puedeAbrir,
  historico,
}: {
  filas: BalanceRow[];
  puedeAjustar: boolean;
  puedeAbrir: boolean;
  historico: boolean;
}) {
  return (
    <details className="mt-1">
      <summary className="cursor-pointer text-xs font-medium text-rose-deep hover:underline">
        Ver detalle ({filas.length})
      </summary>
      <ul className="mt-2 space-y-2">
        {filas.map((b) => (
          <li key={b.id} className="rounded-lg bg-blush-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {b.lot ? `Lote ${b.lot.code}` : "Sin lote"} · {b.location.name}
                {b.location.is_quarantine ? " ⚠" : ""} {!historico && <LotBadge b={b} />}
              </span>
              <span className="flex items-center gap-2 font-semibold">
                {puedeAbrir && b.lot?.sealed && <AbrirCaja lotId={b.lot.id} />}
                {fmtQty(b.quantity)}
              </span>
            </div>
            {puedeAjustar && <AjusteForm b={b} compact />}
          </li>
        ))}
      </ul>
    </details>
  );
}

const TIPOS_PRODUCTO = TIPOS_PRODUCTO_LABEL;

type SP = {
  ok?: string;
  error?: string;
  q?: string;
  ubicacion?: string;
  disp?: string;
  lote?: string;
  tipo?: string;
  vista?: string;
  fecha?: string;
  sort?: string;
  dir?: string;
};

// blister/pack → unidades del mismo lote (ej. 500 blisters x4 → 2000 monodosis)
function SepararForm({ sep, filas, destino }: { sep: Separable; filas: BalanceRow[]; destino: string }) {
  const origenes = filas.filter((f) => !enCajaCerrada(f) && Number(f.quantity) > 0);
  if (origenes.length === 0) return null;
  return (
    <details className="mt-1">
      <summary className="cursor-pointer py-1 text-xs font-medium text-rose-deep hover:underline">
        Separar en unidades
      </summary>
      <form action={separarProducto} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="producto" value={sep.id} />
        <input type="hidden" name="envio" value={crypto.randomUUID()} />
        <select name="origen" required aria-label="Lote y ubicación" className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
          {origenes.map((f) => (
            <option key={f.id} value={`${f.lot?.id ?? ""}|${f.location.id}`}>
              {f.lot ? `Lote ${f.lot.code}` : "Sin lote"} · {f.location.name} ({fmtQty(Number(f.quantity))})
            </option>
          ))}
        </select>
        <input
          type="number"
          name="cantidad"
          min="1"
          step="1"
          required
          placeholder={`Cant. ${sep.label}`}
          aria-label={`Cantidad de ${sep.label} a separar`}
          className="w-32 rounded-lg border border-line px-3 py-2 text-sm"
        />
        <SubmitButton
          confirmar={`¿Confirmás? Se restan esos ${sep.label} y se suman ${sep.factor} ${destino} por cada uno, del mismo lote.`}
          className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white"
        >
          Separar
        </SubmitButton>
      </form>
      <p className="mt-1 text-xs text-soft">Cada {sep.label} se convierte en {sep.factor} × {destino}, con el mismo lote y vencimiento.</p>
    </details>
  );
}

function haceCuanto(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} día(s)`;
}

function ChipWix() {
  return (
    <span title="Wix muestra el disponible de este producto (Depósito + Store)" className="ml-1.5 whitespace-nowrap rounded-full bg-emerald-100 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-emerald-800">
      ✓ Wix
    </span>
  );
}

// ¿Wix está mostrando nuestro stock?
function CartelWix({ wix }: { wix: EstadoWixStock }) {
  if (!wix.activo) {
    return (
      <div className="mb-3 rounded-lg border border-line bg-white px-3 py-2 text-sm text-soft">
        Wix no está sincronizado con este stock: la publicación está apagada en{" "}
        <Link href="/wix" className="font-semibold text-rose-deep hover:underline">Integración Wix</Link>.
      </div>
    );
  }
  const problemas = wix.errores > 0 || !wix.ultima;
  return (
    <div className={`mb-3 rounded-lg border px-3 py-2 text-sm ${problemas ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
      <b>{problemas ? "⚠ Wix sincronizado con problemas" : "✓ Sincronizado al stock de Wix"}</b>
      <span>
        {" "}· Wix muestra el disponible de Depósito + Store de {wix.productos.size} producto(s) marcados con ✓ Wix
        {wix.ultima ? ` · última actualización ${haceCuanto(wix.ultima)}` : " · todavía no se publicó"}
        {wix.pendientes > 0 && ` · ${wix.pendientes} producto(s) por actualizar en los próximos minutos`}
        {wix.errores > 0 && ` · ${wix.errores} SKU con error al publicar`}
        {!!wix.diferencias && ` · ${wix.diferencias} diferencia(s) corregidas en la última conciliación`}
      </span>
      {problemas && (
        <Link href="/wix" className="ml-1 font-semibold text-rose-deep hover:underline">Ver Integración Wix →</Link>
      )}
    </div>
  );
}

export default async function StockPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireSection("stock");
  const sp = await searchParams;
  // stock a una fecha pasada: se reconstruye desde los movimientos (solo lectura)
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const fecha = sp.fecha && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) && sp.fecha < hoy ? sp.fecha : null;
  const historico = !!fecha;
  if (historico) delete sp.disp; // el disponible de un día pasado no se puede saber (estados de lote cambian)
  const puedeAjustar = !historico && (user.role === "ADMIN" || user.role === "MANAGER");
  const puedeAbrir = !historico && can(user, "ingresos");
  const [balances, locations, productos, reservados, wix, separables, enPreventa] = await Promise.all([
    fecha ? getBalancesAt(fecha) : getBalances(),
    getLocations(),
    getProducts(),
    historico ? Promise.resolve(new Map<string, number>()) : getReservados(),
    historico ? Promise.resolve(null) : getEstadoWixStock(),
    getSeparables(),
    historico ? Promise.resolve(new Map<string, number>()) : getReservadosPreventa(),
  ]);
  // blister/pack sin separar: al lado de las unidades sueltas se muestra cuánto hay en blister
  const nombreDe = new Map(productos.map((p) => [p.id, p.name]));
  const separableDe = new Map(separables.map((x) => [x.id, x]));
  const sinSeparar = (pid: string) =>
    separables
      .filter((x) => x.destino === pid)
      .map((x) => ({ ...x, qty: balances.filter((b) => b.product.id === x.id).reduce((t, b) => t + Number(b.quantity), 0) }))
      .filter((x) => x.qty > 0);
  const Extras = ({ pid, filas }: { pid: string; filas: BalanceRow[] }) => {
    const sep = separableDe.get(pid);
    return (
      <>
        {sinSeparar(pid).map((x) => (
          <div key={x.id} className="text-xs font-medium text-emerald-800">
            + {fmtQty(x.qty)} {x.label} sin separar (= {fmtQty(x.qty * x.factor)} unidades)
          </div>
        ))}
        {sep && !historico && (
          <div className="text-xs text-soft">Se separa en {sep.factor} × {nombreDe.get(sep.destino) ?? "unidades"}</div>
        )}
        {sep && puedeAjustar && <SepararForm sep={sep} filas={filas} destino={nombreDe.get(sep.destino) ?? "unidades"} />}
      </>
    );
  };
  const enWix = (pid: string) => !!wix?.activo && wix.productos.has(pid);
  // unidades reservadas por pedidos web (por producto, sumando sus ubicaciones)
  const reservadoWebDe = (pid: string, filas: { location: { id: string } }[]) =>
    [...new Set(filas.map((f) => f.location.id))].reduce((s, loc) => s + (reservados.get(`${pid}|${loc}`) ?? 0), 0);
  // apartadas para preventa (ya pagas): se ven en el stock pero no se pueden vender
  const preventaDe = (pid: string, filas: { location: { id: string } }[]) =>
    [...new Set(filas.map((f) => f.location.id))].reduce((s, loc) => s + (enPreventa.get(`${pid}|${loc}`) ?? 0), 0);
  // todo lo que no se puede vender: pedidos web + preventa
  const reservadoDe = (pid: string, filas: { location: { id: string } }[]) => reservadoWebDe(pid, filas) + preventaDe(pid, filas);

  // productos activos sin stock en ninguna ubicación (no tienen renglón en balances)
  const conStock = new Set(balances.map((b) => b.product.id));
  let sinStock = productos.filter((p) => p.active && !conStock.has(p.id) && (!sp.tipo || p.type === sp.tipo));
  if (sp.q) {
    const needle = sp.q.toLowerCase();
    sinStock = sinStock.filter(
      (p) => p.name.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle)
    );
  }
  // los productos en 0 en todas partes no aplican cuando se mira un grupo de ubicaciones
  const mostrarSinStock = (!sp.disp || sp.disp === "cero") && !sp.lote && sp.ubicacion !== UBICACION_LABS;

  let rows = filtrarBalances(balances, sp);

  const key = (b: BalanceRow, col: string): string | number => {
    switch (col) {
      case "sku":
        return b.product.sku;
      case "producto":
        return b.product.name;
      case "lote":
        return b.lot?.code ?? "";
      case "vence":
        return b.lot?.expires_on ?? "9999";
      case "ubicacion":
        return b.location.name;
      case "cantidad":
        return Number(b.quantity);
      default:
        return 0;
    }
  };
  if (sp.sort) rows = [...rows].sort((a, b) => cmp(key(a, sp.sort!), key(b, sp.sort!), sp.dir));

  const total = rows.reduce((s, b) => s + Number(b.quantity), 0);

  // vista por producto (default): total del producto + desglose por lote
  const porLote = sp.vista === "lote";
  type Grupo = {
    product: BalanceRow["product"];
    total: number;
    disponible: number;
    cerrado: number;
    vence: string | null;
    lotes: Map<string, LoteChip>;
    filas: BalanceRow[];
  };
  const grupos = new Map<string, Grupo>();
  for (const b of rows) {
    let g = grupos.get(b.product.id);
    if (!g) {
      g = { product: b.product, total: 0, disponible: 0, cerrado: 0, vence: null, lotes: new Map(), filas: [] };
      grupos.set(b.product.id, g);
    }
    const q = Number(b.quantity);
    g.total += q;
    if (isAvailable(b)) g.disponible += q;
    if (enCajaCerrada(b)) g.cerrado += q;
    const venc = b.lot?.expires_on ?? null;
    if (venc && (!g.vence || venc < g.vence)) g.vence = venc;
    const k = b.lot?.id ?? "";
    const l = g.lotes.get(k) ?? { id: b.lot?.id ?? null, code: b.lot?.code ?? null, qty: 0, vence: venc, cerrado: !historico && !!b.lot?.sealed };
    l.qty += q;
    g.lotes.set(k, l);
    g.filas.push(b);
  }
  const keyGrupo = (g: Grupo, col: string): string | number => {
    switch (col) {
      case "sku":
        return g.product.sku;
      case "producto":
        return g.product.name;
      case "vence":
        return g.vence ?? "9999";
      case "cantidad":
        return g.total;
      default:
        return 0;
    }
  };
  let listaGrupos = [...grupos.values()];
  listaGrupos = sp.sort
    ? listaGrupos.sort((a, b) => cmp(keyGrupo(a, sp.sort!), keyGrupo(b, sp.sort!), sp.dir))
    : listaGrupos.sort((a, b) => b.total - a.total);
  const lotesOrdenados = (g: Grupo) =>
    [...g.lotes.values()].sort(
      (a, b) => Number(a.cerrado) - Number(b.cerrado) || (a.vence ?? "9999").localeCompare(b.vence ?? "9999")
    );

  const linkVista = (v: string) => {
    const params = new URLSearchParams();
    for (const [k, val] of Object.entries(sp)) {
      if (val && !["ok", "error", "vista", "sort", "dir"].includes(k)) params.set(k, val);
    }
    if (v === "lote") params.set("vista", "lote");
    const qs = params.toString();
    return qs ? `/stock?${qs}` : "/stock";
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <PageTitle>Stock</PageTitle>
        <a
          href={`/api/export/stock${(() => {
            const p = new URLSearchParams();
            for (const k of ["q", "lote", "ubicacion", "tipo", "disp"] as const) if (sp[k]) p.set(k, sp[k]!);
            if (fecha) p.set("fecha", fecha);
            return p.toString() ? `?${p.toString()}` : "";
          })()}`}
          className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-rose-deep hover:border-blush"
        >
          Descargar Excel
        </a>
      </div>

      <div className="mb-3 inline-flex rounded-lg border border-line bg-white p-1 text-sm">
        <Link
          href={linkVista("producto")}
          className={`rounded-md px-3 py-1.5 font-medium ${!porLote ? "bg-rose-deep text-white" : "text-soft hover:text-ink"}`}
        >
          Por producto
        </Link>
        <Link
          href={linkVista("lote")}
          className={`rounded-md px-3 py-1.5 font-medium ${porLote ? "bg-rose-deep text-white" : "text-soft hover:text-ink"}`}
        >
          Por lote y ubicación
        </Link>
      </div>

      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {porLote && <input type="hidden" name="vista" value="lote" />}
        <input
          type="search"
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Buscar SKU, producto o lote…"
          className={`${input} sm:col-span-2`}
        />
        <input
          type="search"
          name="lote"
          defaultValue={sp.lote ?? ""}
          placeholder="N° de lote (o &quot;sin&quot;)"
          aria-label="Filtrar por lote"
          className={input}
        />
        <select name="tipo" defaultValue={sp.tipo ?? ""} aria-label="Tipo de producto" className={input}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPOS_PRODUCTO).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select name="ubicacion" defaultValue={sp.ubicacion ?? ""} className={`${input} lg:col-span-2`}>
          <option value="">Todas las ubicaciones</option>
          <option value={UBICACION_VENTA}>Depósito + Store</option>
          <option value={UBICACION_LABS}>Todos los laboratorios</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-soft sm:col-span-2">
          <span className="shrink-0">Stock al día</span>
          <input
            type="date"
            name="fecha"
            defaultValue={fecha ?? ""}
            min="2026-09-30"
            max={hoy}
            aria-label="Ver el stock que había al cierre de un día"
            className={`${input} min-w-0`}
          />
        </label>
        <div className="flex gap-2 sm:col-span-2">
          {!historico && (
            <select name="disp" defaultValue={sp.disp ?? ""} className={input}>
              <option value="">Disponible y no disp.</option>
              <option value="si">Solo disponible</option>
              <option value="no">Solo no disponible</option>
              <option value="bloq">En cuarentena / bloqueado</option>
              <option value="cero">Solo productos en 0</option>
            </select>
          )}
          <button
            type="submit"
            className="shrink-0 rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper"
          >
            Filtrar
          </button>
        </div>
      </form>

      <Flash ok={sp.ok} error={sp.error} />
      {wix && <CartelWix wix={wix} />}
      {fecha && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>
            📅 Estás viendo el stock que había al <b>cierre del {fecha.split("-").reverse().join("/")}</b>, calculado con los
            movimientos registrados hasta ese día. Es solo consulta: no se puede ajustar.
          </span>
          <Link
            href={(() => {
              const p = new URLSearchParams();
              for (const [k, v] of Object.entries(sp)) if (v && !["fecha", "ok", "error"].includes(k)) p.set(k, v);
              return p.toString() ? `/stock?${p.toString()}` : "/stock";
            })()}
            className="shrink-0 font-semibold text-rose-deep hover:underline"
          >
            Volver a hoy →
          </Link>
        </div>
      )}
      <p className="mb-3 text-sm text-soft">
        {porLote ? `${rows.length} renglón(es)` : `${listaGrupos.length} producto(s)`} · {fmtQty(total)} unidades
        {sp.lote && ` · lote "${sp.lote}"`}
        {mostrarSinStock && sinStock.length > 0 && ` · ${sinStock.length} producto(s) en 0`}
      </p>

      {sp.disp !== "cero" && !porLote && (
        <>
          {/* mobile: tarjetas por producto */}
          <div className="space-y-2 md:hidden">
            {listaGrupos.map((g) => (
              <div key={g.product.id} className="rounded-lg border border-blush-100 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{g.product.name}{enWix(g.product.id) && <ChipWix />}</div>
                    <div className="font-mono text-xs text-soft">{g.product.sku}</div>
                    <Extras pid={g.product.id} filas={g.filas} />
                  </div>
                  <span className="shrink-0 font-display text-3xl leading-none">
                    {fmtQty(g.total)} <span className="font-sans text-xs text-soft">{g.product.unit}</span>
                  </span>
                </div>
                <LotesChips lotes={lotesOrdenados(g)} asignarHref={puedeAjustar ? `/lotes?producto=${g.product.id}` : undefined} puedeAbrir={puedeAbrir} />
                {!historico && (g.disponible !== g.total || reservadoDe(g.product.id, g.filas) > 0) && (
                  <div className="mt-1 text-xs font-medium text-amber-700">
                    Disponible: {fmtQty(g.disponible - reservadoDe(g.product.id, g.filas))}
                    {reservadoWebDe(g.product.id, g.filas) > 0 && ` · 🛒 ${fmtQty(reservadoWebDe(g.product.id, g.filas))} reservadas por pedidos web`}
                    {preventaDe(g.product.id, g.filas) > 0 && ` · 🔖 ${fmtQty(preventaDe(g.product.id, g.filas))} reservadas para preventa`}
                    {g.cerrado > 0 && ` · 🔒 ${fmtQty(g.cerrado)} en caja cerrada`}
                  </div>
                )}
                <DetalleFilas filas={g.filas} puedeAjustar={puedeAjustar} puedeAbrir={puedeAbrir} historico={historico} />
              </div>
            ))}
            {listaGrupos.length === 0 && (
              <Card>
                <p className="text-sm text-soft">Nada coincide con la búsqueda o filtros.</p>
              </Card>
            )}
          </div>

          {/* escritorio: tabla por producto */}
          <Card className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    <SortTh col="sku" sp={sp} path="/stock">SKU</SortTh>
                    <SortTh col="producto" sp={sp} path="/stock">Producto</SortTh>
                    <th className={th}>Lotes</th>
                    <SortTh col="vence" sp={sp} path="/stock">Próx. venc.</SortTh>
                    <SortTh col="cantidad" sp={sp} path="/stock">Total</SortTh>
                    {!historico && <th className={th}>Disponible</th>}
                  </tr>
                </thead>
                <tbody>
                  {listaGrupos.map((g) => (
                    <tr key={g.product.id} className="border-b border-blush-100 align-top">
                      <td className={`${td} font-mono text-xs`}>{g.product.sku}</td>
                      <td className={td}>
                        {g.product.name}
                        {enWix(g.product.id) && <ChipWix />}
                        <Extras pid={g.product.id} filas={g.filas} />
                        <DetalleFilas filas={g.filas} puedeAjustar={puedeAjustar} puedeAbrir={puedeAbrir} historico={historico} />
                      </td>
                      <td className={td}>
                        <LotesChips lotes={lotesOrdenados(g)} asignarHref={puedeAjustar ? `/lotes?producto=${g.product.id}` : undefined} puedeAbrir={puedeAbrir} />
                      </td>
                      <td className={td}>{fmtDate(g.vence)}</td>
                      <td className={`${td} font-semibold`}>
                        {fmtQty(g.total)} <span className="text-xs text-soft">{g.product.unit}</span>
                      </td>
                      {!historico && (
                      <td className={`${td} ${g.disponible !== g.total || reservadoDe(g.product.id, g.filas) > 0 ? "font-medium text-amber-700" : ""}`}>
                        {fmtQty(g.disponible - reservadoDe(g.product.id, g.filas))}
                        {reservadoWebDe(g.product.id, g.filas) > 0 && (
                          <div className="text-xs font-normal text-amber-800">🛒 {fmtQty(reservadoWebDe(g.product.id, g.filas))} reservadas por pedidos web</div>
                        )}
                        {preventaDe(g.product.id, g.filas) > 0 && (
                          <div className="text-xs font-normal text-violet-800">🔖 {fmtQty(preventaDe(g.product.id, g.filas))} reservadas para preventa</div>
                        )}
                        {g.cerrado > 0 && (
                          <div className="text-xs font-normal text-amber-800">🔒 {fmtQty(g.cerrado)} en caja cerrada</div>
                        )}
                      </td>
                      )}
                    </tr>
                  ))}
                  {listaGrupos.length === 0 && (
                    <tr>
                      <td className={td} colSpan={historico ? 5 : 6}>
                        Nada coincide con la búsqueda o filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {sp.disp !== "cero" && porLote && (
      <>
      {/* mobile: tarjetas */}
      <div className="space-y-2 md:hidden">
        {rows.map((b) => (
          <div key={b.id} className="rounded-lg border border-blush-100 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{b.product.name}</span>
              {!historico && <LotBadge b={b} />}
            </div>
            <div className="mt-0.5 font-mono text-xs text-soft">{b.product.sku}</div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="font-display text-3xl leading-none">
                {fmtQty(b.quantity)}{" "}
                <span className="font-sans text-xs text-soft">{b.product.unit}</span>
              </span>
              <span className="text-sm text-soft">
                {b.location.name}
                {b.location.is_quarantine ? " ⚠" : ""}
              </span>
            </div>
            <div className="mt-1 flex justify-between text-xs text-soft">
              <span>
                {b.lot ? `Lote ${b.lot.code}` : "Sin lote"}
                {b.lot?.expires_on ? ` · vence ${fmtDate(b.lot.expires_on)}` : ""}
              </span>
              {!historico && (
                <span className={isAvailable(b) ? "" : "font-medium text-amber-700"}>
                  {isAvailable(b) ? "Disponible" : b.lot?.sealed ? "En caja cerrada" : "No disponible"}
                </span>
              )}
            </div>
            {puedeAbrir && b.lot?.sealed && (
              <div className="mt-2">
                <AbrirCaja lotId={b.lot.id} />
              </div>
            )}
            {puedeAjustar && <AjusteForm b={b} compact />}
          </div>
        ))}
        {rows.length === 0 && (
          <Card>
            <p className="text-sm text-soft">Nada coincide con la búsqueda o filtros.</p>
          </Card>
        )}
      </div>

      {/* escritorio: tabla ordenable */}
      <Card className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <SortTh col="sku" sp={sp} path="/stock">SKU</SortTh>
                <SortTh col="producto" sp={sp} path="/stock">Producto</SortTh>
                <SortTh col="lote" sp={sp} path="/stock">Lote</SortTh>
                {!historico && <th className={th}>Estado lote</th>}
                <SortTh col="vence" sp={sp} path="/stock">Vence</SortTh>
                <SortTh col="ubicacion" sp={sp} path="/stock">Ubicación</SortTh>
                <SortTh col="cantidad" sp={sp} path="/stock">Cantidad</SortTh>
                {!historico && <th className={th}>Disponible</th>}
                {puedeAjustar && <th className={th}></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className="border-b border-blush-100">
                  <td className={`${td} font-mono text-xs`}>{b.product.sku}</td>
                  <td className={td}>{b.product.name}</td>
                  <td className={td}>{b.lot?.code ?? "—"}</td>
                  {!historico && (
                    <td className={td}>
                      <LotBadge b={b} />
                    </td>
                  )}
                  <td className={td}>{fmtDate(b.lot?.expires_on ?? null)}</td>
                  <td className={td}>
                    {b.location.name}
                    {b.location.is_quarantine && (
                      <span className="ml-1 text-xs text-amber-700">(cuarentena)</span>
                    )}
                  </td>
                  <td className={`${td} font-semibold`}>
                    {fmtQty(b.quantity)} <span className="text-xs text-soft">{b.product.unit}</span>
                  </td>
                  {!historico && (
                  <td className={td}>
                    {isAvailable(b) ? "Sí" : b.lot?.sealed ? "Caja cerrada" : "No"}
                    {puedeAbrir && b.lot?.sealed && (
                      <div className="mt-1">
                        <AbrirCaja lotId={b.lot.id} />
                      </div>
                    )}
                  </td>
                  )}
                  {puedeAjustar && (
                    <td className={td}>
                      <AjusteForm b={b} />
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td className={td} colSpan={(puedeAjustar ? 9 : 8) - (historico ? 2 : 0)}>
                    Nada coincide con la búsqueda o filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </>
      )}

      {mostrarSinStock && sinStock.length > 0 && (
        <Card className="mt-4">
          <h2 className="mb-1 font-semibold">Productos en 0 ({sinStock.length})</h2>
          <p className="mb-3 text-sm text-soft">
            Activos sin stock en ninguna ubicación.
            {puedeAjustar &&
              " Con \u201cCargar cantidad\u201d fijás lo que hay realmente (queda como ajuste). Si entró mercadería con lote, usá Nuevo ingreso."}
          </p>
          <ul className="divide-y divide-blush-100">
            {sinStock.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    {p.name}
                    {p.type === "KIT" && (
                      <span className="ml-2 rounded-full bg-blush-100 px-2 py-0.5 text-xs font-medium text-rose-deeper">
                        Kit
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-soft">{p.sku}</div>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                  {p.type === "KIT" ? (
                    <Link
                      href={`/productos/${p.id}`}
                      className="py-1 text-xs font-medium text-rose-deep hover:underline"
                    >
                      Armar kits →
                    </Link>
                  ) : (
                    puedeAjustar && <AjusteSinStock productId={p.id} ubicaciones={locations} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {sp.disp === "cero" && sinStock.length === 0 && (
        <Card>
          <p className="text-sm text-soft">No hay productos en 0.</p>
        </Card>
      )}
    </div>
  );
}
