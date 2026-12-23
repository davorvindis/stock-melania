import Link from "next/link";
import { randomUUID } from "crypto";
import { can, requireUser, vePreventa } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getBalances, getProducts, isAvailable } from "@/lib/queries";
import { ESTADOS_PREVENTA, MEDIOS_PAGO, estadoPreventaClass, getPreventas, getReservasPreventa, numeroComprobante, pendiente, resumenPago, type LineaPreventa, type Preventa } from "@/lib/preventa";
import { anularPagoPreventa, cancelarPreventa, crearPreventa, editarPreventa, entregarPreventas, fijarReservaPreventa, registrarPagoPreventa } from "@/lib/preventa-actions";
import { fmtDate, fmtMoney, fmtQty } from "@/lib/types";
import { IrAlDetalle } from "@/components/ir-al-detalle";
import { Card, Flash, PageTitle, input, label, th, td } from "@/components/ui";
import { getResumenTanda, TANDA_MONODOSIS } from "@/lib/tanda-monodosis";
import { AvisoTopeMonodosis } from "@/components/tanda-monodosis";
import { SubmitButton } from "@/components/submit-button";
import { LineasPreventa } from "@/components/lineas-preventa";
import { FormNuevaPreventa } from "@/components/form-nueva-preventa";
import { BotonPdf } from "@/components/boton-pdf";
import { nombreArchivoComprobante } from "@/lib/comprobante-preventa";

export const dynamic = "force-dynamic";

const ETIQUETA_PAGO = {
  PAGADA: { texto: "pagada", clase: "bg-emerald-100 text-emerald-800" },
  SENADA: { texto: "señada", clase: "bg-sky-100 text-sky-800" },
  ABONO: { texto: "con pago", clase: "bg-sky-100 text-sky-800" },
  SIN_PAGO: { texto: "sin pago", clase: "bg-red-50 text-red-700" },
} as const;

function SelectMedio({ requerido }: { requerido?: boolean }) {
  return (
    <select name="medio" required={requerido} defaultValue="" className={input}>
      <option value="">Elegí…</option>
      {Object.entries(MEDIOS_PAGO).map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  );
}

type SP = { ok?: string; error?: string; estado?: string; q?: string; form?: string; orden?: string };

const ORDENES = {
  nuevas: "Fecha: más nuevas primero",
  viejas: "Fecha: más viejas primero",
  menos: "De menos a más entregado",
  mas: "De más a menos entregado",
  falta: "Más cantidad pendiente primero",
} as const;

// % entregado sin redondear a 0 o 100 cuando todavía no es exacto (ej. 995 de 1.000 es 99%, no 100%)
function pctEntregado(pedido: number, entregado: number) {
  if (pedido <= 0 || entregado <= 0) return 0;
  if (entregado >= pedido) return 100;
  return Math.min(99, Math.max(1, Math.round((entregado / pedido) * 100)));
}

// avance de un producto de la preventa: lo entregado en verde y lo que falta en rojo (mismos colores que la tortita)
function AvanceLinea({ l }: { l: LineaPreventa }) {
  const pedido = Number(l.quantity);
  const entregado = Number(l.delivered);
  const falta = pendiente(l);
  const pct = pctEntregado(pedido, entregado);
  return (
    <div className="grid gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.6fr)] sm:items-center">
      <span className="truncate text-sm">
        <b>{fmtQty(pedido)}</b> × {l.product.name}
      </span>
      <span
        role="img"
        aria-label={`${pct}% entregado`}
        className={`block h-2.5 w-full overflow-hidden rounded-full ${falta > 0 ? "bg-red-500" : "bg-emerald-300"}`}
      >
        <span className="block h-full bg-emerald-300" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs">
        {falta <= 0 ? (
          <span className="font-medium text-emerald-700">Entregado completo</span>
        ) : (
          <>
            <span className="text-emerald-700">
              Entregado <b>{fmtQty(entregado)}</b> ({pct}%)
            </span>
            {" · "}
            <span className="text-red-700">
              Falta <b>{fmtQty(falta)}</b> ({100 - pct}%)
            </span>
          </>
        )}
      </span>
    </div>
  );
}

export default async function PreventaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  if (!vePreventa(user)) redirect(`/?error=${encodeURIComponent("No tenés permiso para esa sección")}`);
  // solo consulta (ej. Depósito para ir armando): lista y cantidades, sin montos ni acciones
  const completo = can(user, "preventa");
  const sp = await searchParams;
  const [preventas, productos, balances, { reservas }, tanda] = await Promise.all([
    getPreventas(),
    getProducts(),
    getBalances(),
    getReservasPreventa(),
    // cuánto queda para prevender de la tanda de Monodosis 1 y 2 (quien carga preventas)
    completo ? getResumenTanda().catch(() => null) : Promise.resolve(null),
  ]);
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

  const abiertas = preventas.filter((p) => p.status === "PENDIENTE" || p.status === "PARCIAL");
  // stock disponible por producto (para "entregar desde stock"): lo que está en un laboratorio no se puede entregar
  const disponibles = balances.filter((b) => isAvailable(b) && !b.location.supplier_id);
  const stockDe = (pid: string) => disponibles.filter((b) => b.product.id === pid);
  const totalStock = (pid: string) => stockDe(pid).reduce((s, b) => s + Number(b.quantity), 0);

  // resumen: prevendido pendiente por producto
  const resumen = new Map<string, { nombre: string; unidad: string; pendiente: number; clientes: Set<string> }>();
  for (const p of abiertas) {
    for (const l of p.lines) {
      const falta = pendiente(l);
      if (falta <= 0) continue;
      const r = resumen.get(l.product.id) ?? { nombre: l.product.name, unidad: l.product.unit, pendiente: 0, clientes: new Set() };
      r.pendiente += falta;
      r.clientes.add(p.customer);
      resumen.set(l.product.id, r);
    }
  }
  const filasResumen = [...resumen.entries()].sort((a, b) => b[1].pendiente - a[1].pendiente);

  const estado = sp.estado ?? "abiertas";
  let lista = estado === "abiertas" ? abiertas : estado === "todas" ? preventas : preventas.filter((p) => p.status === estado);
  if (sp.q) {
    const t = sp.q.toLowerCase();
    lista = lista.filter(
      (p) =>
        p.customer.toLowerCase().includes(t) ||
        (p.order_ref ?? "").toLowerCase().includes(t) ||
        p.lines.some((l) => l.product.name.toLowerCase().includes(t) || l.product.sku.toLowerCase().includes(t))
    );
  }
  const orden = sp.orden && sp.orden in ORDENES ? (sp.orden as keyof typeof ORDENES) : "nuevas";
  const faltaDe = (p: Preventa) => p.lines.reduce((s, l) => s + Math.max(0, pendiente(l)), 0);
  const avanceDe = (p: Preventa) => {
    const pedido = p.lines.reduce((s, l) => s + Number(l.quantity), 0);
    return pedido > 0 ? 1 - faltaDe(p) / pedido : 1;
  };
  // getPreventas ya viene de la más nueva a la más vieja; a igual avance, primero la más vieja
  if (orden !== "nuevas") lista = [...lista].reverse();
  if (orden === "menos") lista.sort((a, b) => avanceDe(a) - avanceDe(b));
  if (orden === "mas") lista.sort((a, b) => avanceDe(b) - avanceDe(a));
  if (orden === "falta") lista.sort((a, b) => faltaDe(b) - faltaDe(a));
  const opciones = productos
    .filter((p) => p.active && p.type !== "KIT")
    .map((p) => ({ value: p.id, label: `${p.name} · ${p.sku}` }));

  return (
    <div>
      <PageTitle>Preventa</PageTitle>
      <Flash ok={sp.ok} error={sp.form === "nueva" ? undefined : sp.error} />
      {tanda && <AvisoTopeMonodosis r={tanda} />}
      {tanda && !tanda.llegoAlTope && (
        <p className="mb-3 rounded-lg bg-blush-50 px-3 py-2 text-sm">
          <b>{TANDA_MONODOSIS.nombre}:</b> vendidas o reservadas {fmtQty(tanda.vendidas)} (preventas, web, Store y mayoristas) · quedan{" "}
          <b className={tanda.restanPreventa <= 2_000 ? "text-amber-700" : ""}>{fmtQty(tanda.restanPreventa)}</b> para prevender (tope{" "}
          {fmtQty(tanda.tope)}).
        </p>
      )}
      {!completo && (
        <p className="mb-4 rounded-lg bg-blush-50 px-3 py-2 text-sm text-soft">
          Solo consulta: ves qué está prevendido y cuánto falta entregar de cada producto, para ir armando. Las entregas se registran desde el reparto del ingreso o
          las hace Yura.
        </p>
      )}

      {filasResumen.length > 0 && (
        <Card className="mb-4">
          <h2 className="mb-2 font-semibold">Prevendido pendiente de entregar</h2>
          <p className="mb-2 text-xs text-soft">
            <b>Reservado para preventa:</b> unidades del Depósito apartadas para las preventas (ya están pagas). Se ven en el stock pero nadie las puede vender ni
            transferir, y no se publican en Wix. Cada entrega de preventa la va bajando sola.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Producto</th>
                  <th className={th}>Pendiente</th>
                  <th className={th}>Clientes</th>
                  <th className={th}>Stock disponible hoy</th>
                  <th className={th}>Reservado para preventa (Depósito)</th>
                </tr>
              </thead>
              <tbody>
                {filasResumen.map(([pid, r]) => {
                  const stock = totalStock(pid);
                  return (
                    <tr key={pid} className="border-b border-blush-100">
                      <td className={`${td} font-medium`}>{r.nombre}</td>
                      <td className={`${td} font-semibold`}>
                        {fmtQty(r.pendiente)} {r.unidad}
                      </td>
                      <td className={td}>{r.clientes.size}</td>
                      <td className={`${td} ${stock > 0 ? "font-medium text-emerald-700" : "text-soft"}`}>
                        {stock > 0 ? `${fmtQty(stock)} · se puede entregar` : "sin stock (en producción)"}
                      </td>
                      <td className={td}>
                        {(reservas.get(pid) ?? 0) > 0 && (
                          <p className="font-semibold text-violet-800">🔒 {fmtQty(reservas.get(pid)!)} {r.unidad}</p>
                        )}
                        {completo && stock > 0 && (
                          <form action={fijarReservaPreventa} className="mt-1 flex items-center gap-1">
                            <input type="hidden" name="producto" value={pid} />
                            <input
                              name="cantidad"
                              type="number"
                              min={0}
                              step="any"
                              max={r.pendiente}
                              defaultValue={reservas.get(pid) ?? ""}
                              placeholder="0"
                              className={`${input} w-28 py-1`}
                              aria-label={`Reservar ${r.nombre} para preventa`}
                            />
                            <SubmitButton className="rounded-lg border border-line bg-white px-2 py-1 text-xs font-medium hover:bg-blush-50">
                              {(reservas.get(pid) ?? 0) > 0 ? "Cambiar" : "Reservar"}
                            </SubmitButton>
                          </form>
                        )}
                        {!completo && !(reservas.get(pid) ?? 0) && <span className="text-soft">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {completo && (
      <Card className="mb-4">
        <details open={sp.form === "nueva" || preventas.length === 0}>
          <summary className="cursor-pointer font-semibold text-rose-deep">+ Nueva preventa</summary>
          <FormNuevaPreventa
            action={crearPreventa}
            errorServidor={sp.form === "nueva" ? sp.error : undefined}
            pie={
              <>
                <SubmitButton className="rounded-lg bg-rose-deep px-5 py-2.5 font-semibold text-white hover:bg-rose-deeper">
                  Guardar preventa
                </SubmitButton>
                <p className="mt-2 text-xs text-soft">
                  No mueve stock: queda reservada hasta que entre la mercadería. Al cargar el ingreso te va a aparecer para entregarla.
                </p>
              </>
            }
          >
            <div className="sm:col-span-2">
              <label className={label}>Cliente *</label>
              <input type="text" name="cliente" required placeholder="ej. Gabriela Messynger" className={input} />
            </div>
            <div>
              <label className={label}>N° de pedido</label>
              <input type="text" name="pedido" placeholder="ej. Pedido n.º 90012" className={input} />
            </div>
            <div>
              <label className={label}>Canal</label>
              <select name="canal" defaultValue="MAYORISTA" className={input}>
                <option value="MAYORISTA">Mayorista</option>
                <option value="MINORISTA">Minorista</option>
              </select>
            </div>
            <div>
              <label className={label}>Fecha *</label>
              <input type="date" name="fecha" required defaultValue={hoy} className={input} />
            </div>
            <div className="sm:col-span-3">
              <label className={label}>Notas</label>
              <input type="text" name="notas" placeholder="ej. envío por Andreani" className={input} />
            </div>
            <div>
              <label className={label}>Total de la preventa</label>
              <input type="text" inputMode="decimal" name="total" placeholder="opcional, ej. 1.500.000" className={input} />
            </div>
            <div>
              <label className={label}>Monto abonado</label>
              <input type="text" inputMode="decimal" name="abonado" placeholder="ej. 500.000" className={input} />
            </div>
            <div>
              <label className={label}>Medio de pago</label>
              <SelectMedio />
            </div>
            <p className="self-end text-xs text-soft">Si pagó algo al reservar. Después podés sumar más pagos desde la preventa.</p>
            <div className="sm:col-span-4">
              <label className={label}>Productos *</label>
              <LineasPreventa productos={opciones} />
            </div>
          </FormNuevaPreventa>
        </details>
      </Card>
      )}

      <form id="lista" method="get" className="mb-3 flex scroll-mt-4 flex-wrap gap-2">
        <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar cliente, pedido o producto…" className={`${input} w-auto flex-1`} />
        <select name="estado" defaultValue={estado} aria-label="Estado" className={`${input} w-auto`}>
          <option value="abiertas">Pendientes y parciales</option>
          <option value="PENDIENTE">Sin entregar nada</option>
          <option value="PARCIAL">Entrega parcial</option>
          <option value="ENTREGADA">Entregado completo</option>
          <option value="CANCELADA">Canceladas</option>
          <option value="todas">Todas</option>
        </select>
        <select name="orden" defaultValue={orden} aria-label="Ordenar" className={`${input} w-auto`}>
          {Object.entries(ORDENES).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
          Filtrar
        </button>
      </form>
      <p className="mb-3 text-sm text-soft">
        {lista.length} preventa(s)
        {(sp.q || sp.estado || sp.orden) && (
          <>
            {" · "}
            <Link href="/preventa" className="font-medium text-rose-deep hover:underline">
              Limpiar
            </Link>
          </>
        )}
      </p>

      <div className="space-y-2">
        {lista.map((p) => {
          const abierta = p.status === "PENDIENTE" || p.status === "PARCIAL";
          const conStock = p.lines.filter((l) => pendiente(l) > 0 && totalStock(l.product.id) > 0);
          const pago = resumenPago(p);
          const etiquetaPago = pago.estado ? ETIQUETA_PAGO[pago.estado] : null;
          return (
            <details key={p.id} className="rounded-xl border border-line bg-white p-3">
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <b>{p.customer}</b>
                    <span className="text-sm text-soft">
                      {p.order_ref ? ` · ${p.order_ref}` : ""} · {fmtDate(p.order_date)} · {p.channel === "MAYORISTA" ? "mayorista" : "minorista"}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {abierta && conStock.length > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">hay stock</span>
                    )}
                    {completo && etiquetaPago && p.status !== "CANCELADA" && (
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${etiquetaPago.clase}`}>{etiquetaPago.texto}</span>
                    )}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${estadoPreventaClass(p.status)}`}>{ESTADOS_PREVENTA[p.status]}</span>
                  </span>
                </div>
                {p.status === "CANCELADA" ? (
                  <div className="mt-0.5 truncate text-sm">{p.lines.map((l) => `${fmtQty(l.quantity)} × ${l.product.name}`).join(" · ")}</div>
                ) : (
                  <div className="mt-1.5 space-y-2 sm:space-y-1">
                    {p.lines.map((l) => (
                      <AvanceLinea key={l.id} l={l} />
                    ))}
                  </div>
                )}
              </summary>
              <div className="mt-3 border-t border-blush-100 pt-2">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-soft">
                      <th className="py-1">Producto</th>
                      <th className="py-1">Pedido</th>
                      <th className="py-1">Entregado</th>
                      <th className="py-1">Pendiente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.lines.map((l) => (
                      <tr key={l.id} className="border-t border-blush-100">
                        <td className="py-1.5">{l.product.name}</td>
                        <td className="py-1.5">{fmtQty(l.quantity)}</td>
                        <td className="py-1.5">{Number(l.delivered) ? fmtQty(l.delivered) : "—"}</td>
                        <td className={`py-1.5 font-semibold ${pendiente(l) > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                          {pendiente(l) > 0 ? fmtQty(pendiente(l)) : "✓"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {p.notes && <p className="mt-2 text-sm text-soft">📝 {p.notes}</p>}
                <p className="mt-1 text-xs text-soft">Cargó {p.created_by ?? "—"}</p>

                {completo && (
                <div className="mt-3 rounded-lg border border-blush-100 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold">💵 Pagos</h3>
                    <span className="text-sm">
                      Abonado <b>{fmtMoney(pago.pagado)}</b>
                      {pago.total !== null && (
                        <>
                          {" "}de {fmtMoney(pago.total)}
                          {" · "}
                          {pago.saldo ? <b className="text-amber-700">falta {fmtMoney(pago.saldo)}</b> : <b className="text-emerald-700">pagada</b>}
                        </>
                      )}
                    </span>
                  </div>
                  {p.payments.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {p.payments.map((x) => (
                        <li key={x.id} className={`flex flex-wrap items-center gap-x-2 border-t border-blush-100 pt-1 ${x.voided_at ? "text-soft line-through" : ""}`}>
                          <span>{fmtDate(x.paid_on)}</span>
                          <span className="font-semibold">{fmtMoney(x.amount)}</span>
                          <span className="text-soft">
                            {MEDIOS_PAGO[x.method] ?? x.method}
                            {x.notes ? ` · ${x.notes}` : ""} · cargó {x.created_by ?? "—"}
                          </span>
                          {x.voided_at ? (
                            <span className="text-xs no-underline">anulado por {x.voided_by}: {x.void_reason}</span>
                          ) : (
                            p.status !== "CANCELADA" && (
                              <details className="ml-auto">
                                <summary className="cursor-pointer text-xs text-soft hover:text-red-700">Anular</summary>
                                <form action={anularPagoPreventa} className="mt-1 flex flex-wrap gap-2">
                                  <input type="hidden" name="pago" value={x.id} />
                                  <input type="text" name="motivo" required placeholder="Motivo" className="rounded-lg border border-line px-2 py-1 text-sm" />
                                  <SubmitButton className="rounded-lg border border-red-300 px-3 py-1 text-xs font-semibold text-red-700">Anular pago</SubmitButton>
                                </form>
                              </details>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {p.status !== "CANCELADA" && (
                    <div className="mt-3 space-y-2">
                      <BotonPdf
                        href={`/api/preventa/${p.id}/comprobante`}
                        nombre={nombreArchivoComprobante(p)}
                        className="inline-block rounded-lg border border-rose-deep px-3 py-1.5 text-sm font-semibold text-rose-deep hover:bg-blush-50 disabled:opacity-60"
                      >
                        📄 Descargar comprobante
                      </BotonPdf>
                      <details className="rounded-lg open:bg-blush-50/50 open:p-2">
                        <summary className="cursor-pointer text-sm font-medium text-rose-deep">+ Registrar pago</summary>
                        <form action={registrarPagoPreventa} className="mt-2 grid gap-2 sm:grid-cols-4">
                          <input type="hidden" name="preventa" value={p.id} />
                          <input type="hidden" name="idem" value={randomUUID()} />
                          <div>
                            <label className={label}>Monto *</label>
                            <input type="text" inputMode="decimal" name="monto" required placeholder="ej. 500.000" className={input} />
                          </div>
                          <div>
                            <label className={label}>Medio *</label>
                            <SelectMedio requerido />
                          </div>
                          <div>
                            <label className={label}>Fecha *</label>
                            <input type="date" name="fecha" required defaultValue={hoy} className={input} />
                          </div>
                          <div>
                            <label className={label}>Nota</label>
                            <input type="text" name="notas" placeholder="ej. seña, resto" className={input} />
                          </div>
                          <div className="sm:col-span-4">
                            <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
                              Guardar pago
                            </SubmitButton>
                          </div>
                        </form>
                      </details>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-soft">
                    Comprobante N° {numeroComprobante(p.receipt_no)}: PDF para mandarle al cliente con los productos, las cantidades y lo abonado (sin precios).
                  </p>
                </div>
                )}

                {completo && abierta && conStock.length > 0 && (
                  <form action={entregarPreventas} className="mt-3 rounded-lg bg-emerald-50/60 p-3">
                    <input type="hidden" name="idem" value={randomUUID()} />
                    <input type="hidden" name="volver" value="/preventa" />
                    <input type="hidden" name="back" value="/preventa" />
                    <h3 className="mb-2 text-sm font-semibold">Entregar desde el stock</h3>
                    <div className="space-y-2">
                      {conStock.map((l) => {
                        const origenes = stockDe(l.product.id);
                        return (
                          <div key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="min-w-40 flex-1">{l.product.name}</span>
                            <input type="hidden" name="al_line" value={l.id} />
                            <select
                              name="al_loc_lot"
                              aria-label="Desde dónde sale"
                              className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm"
                              defaultValue={`${origenes[0].location.id}|${origenes[0].lot?.id ?? ""}`}
                            >
                              {origenes.map((b) => (
                                <option key={b.id} value={`${b.location.id}|${b.lot?.id ?? ""}`}>
                                  {b.location.name}
                                  {b.lot ? ` · lote ${b.lot.code}` : ""} ({fmtQty(b.quantity)})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              name="al_qty"
                              min="0"
                              max={pendiente(l)}
                              step="any"
                              defaultValue={Math.min(pendiente(l), Number(origenes[0].quantity))}
                              aria-label="Cantidad a entregar"
                              className="w-24 rounded-lg border border-line px-2 py-1.5 text-center"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <SubmitButton className="mt-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                      Entregar (registra la venta)
                    </SubmitButton>
                  </form>
                )}

                {completo && abierta && (
                  <details className="mt-3 rounded-lg border border-blush-100 p-3 open:bg-blush-50/50">
                    <summary className="cursor-pointer text-sm font-medium text-rose-deep">✏️ Editar preventa</summary>
                    <form action={editarPreventa} className="mt-3 grid gap-3 sm:grid-cols-4">
                      <input type="hidden" name="preventa" value={p.id} />
                      <div className="sm:col-span-2">
                        <label className={label}>Cliente *</label>
                        <input type="text" name="cliente" required defaultValue={p.customer} className={input} />
                      </div>
                      <div>
                        <label className={label}>N° de pedido</label>
                        <input type="text" name="pedido" defaultValue={p.order_ref ?? ""} className={input} />
                      </div>
                      <div>
                        <label className={label}>Canal</label>
                        <select name="canal" defaultValue={p.channel} className={input}>
                          <option value="MAYORISTA">Mayorista</option>
                          <option value="MINORISTA">Minorista</option>
                        </select>
                      </div>
                      <div>
                        <label className={label}>Fecha *</label>
                        <input type="date" name="fecha" required defaultValue={p.order_date} className={input} />
                      </div>
                      <div className="sm:col-span-3">
                        <label className={label}>Notas / comentarios</label>
                        <input type="text" name="notas" defaultValue={p.notes ?? ""} placeholder="ej. pidió agregar 10 monodosis más" className={input} />
                      </div>
                      <div>
                        <label className={label}>Total de la preventa</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          name="total"
                          defaultValue={p.total_amount === null ? "" : String(Number(p.total_amount)).replace(".", ",")}
                          placeholder="opcional"
                          className={input}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className={label}>Cantidades</label>
                        <div className="space-y-2">
                          {p.lines.map((l) => (
                            <div key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
                              <input type="hidden" name="ed_line" value={l.id} />
                              <span className="min-w-40 flex-1">{l.product.name}</span>
                              <input
                                type="number"
                                name="ed_qty"
                                min={Number(l.delivered)}
                                step="any"
                                required
                                defaultValue={Number(l.quantity)}
                                aria-label={`Cantidad de ${l.product.name}`}
                                className="w-24 rounded-lg border border-line bg-white px-2 py-1.5 text-center"
                              />
                              <span className="w-full text-xs text-soft sm:w-48">
                                {Number(l.delivered) > 0 ? `ya entregados ${fmtQty(l.delivered)}: no puede ser menos` : "en 0 se quita de la preventa"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="sm:col-span-4">
                        <label className={label}>Agregar productos</label>
                        <LineasPreventa productos={opciones} opcional />
                        <p className="mt-1 text-xs text-soft">Si el producto ya está en la preventa, se suma a esa cantidad.</p>
                      </div>
                      <div className="sm:col-span-4">
                        <SubmitButton className="rounded-lg bg-rose-deep px-5 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
                          Guardar cambios
                        </SubmitButton>
                      </div>
                    </form>
                  </details>
                )}

                {completo && abierta && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-soft hover:text-red-700">Cancelar preventa</summary>
                    <form action={cancelarPreventa} className="mt-2 flex flex-wrap gap-2">
                      <input type="hidden" name="preventa" value={p.id} />
                      <input type="text" name="motivo" required placeholder="Motivo" className="rounded-lg border border-line px-2 py-1.5 text-sm" />
                      <SubmitButton className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700">Cancelar</SubmitButton>
                    </form>
                  </details>
                )}
              </div>
            </details>
          );
        })}
        {lista.length === 0 && (
          <Card>
            <p className="text-sm text-soft">No hay preventas {estado === "abiertas" ? "pendientes" : "con este filtro"}.</p>
          </Card>
        )}
      </div>
      <IrAlDetalle />
    </div>
  );
}
