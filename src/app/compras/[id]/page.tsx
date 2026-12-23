import Link from "next/link";
import { requireSection, can } from "@/lib/auth";
import { getLocations, getProducts, getSuppliers } from "@/lib/queries";
import { ESTADOS_ABIERTOS, ESTADOS_OC, estadoOcClass, getIngresosDeOrden, getOrden } from "@/lib/compras";
import { eliminarEnvio, eliminarOrden, marcarEnvioEntregado, registrarEnvio } from "@/lib/compras-actions";
import { fmtDate, fmtMoney, fmtQty } from "@/lib/types";
import { Card, Flash, PageTitle, input, label, th, td } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { OrdenForm } from "@/components/orden-form";
import { OrdenPdf } from "@/components/orden-pdf";
import { nombreArchivoOrden } from "@/lib/orden-compra-pdf";
import { ArchivoComprobante } from "@/components/archivo-comprobante";
import { adjuntarComprobante, editarDatosIngreso } from "@/lib/actions";
import { ESTADO_CHEQUE_LABEL, getChequesDeOrden, type Cheque } from "@/lib/cheques";
import { cambiarEstadoCheque, crearChequesOrden } from "@/lib/cheques-actions";

export const dynamic = "force-dynamic";

export default async function DetalleOrden({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireSection("compras");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const orden = /^[0-9a-f-]{36}$/i.test(id) ? await getOrden(id) : null;
  if (!orden) {
    return (
      <div>
        <PageTitle>Orden inexistente</PageTitle>
        <Link href="/compras" className="text-rose-deep hover:underline">
          ← Volver a órdenes de compra
        </Link>
      </div>
    );
  }
  // el código del lote se corrige en su ficha (Joel, Mel, Yura)
  const puedeLote = user.role === "ADMIN" || user.role === "MANAGER";
  // forma de pago con cheques: la ven y cargan quienes tienen la pestaña Cheques (Joel y Mel)
  const veCheques = can(user, "cheques");
  const [ingresos, proveedores, productos, ubicaciones, cheques] = await Promise.all([
    getIngresosDeOrden(id),
    getSuppliers(),
    getProducts(),
    getLocations(),
    veCheques ? getChequesDeOrden(id) : Promise.resolve([] as Cheque[]),
  ]);
  // lugares sugeridos para los envíos: ubicaciones propias + proveedores
  const lugares = [...new Set([...ubicaciones.map((u) => u.name), ...proveedores.filter((p) => p.active).map((p) => p.name)])];
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const ultimoDestino = orden.shipments[orden.shipments.length - 1]?.to_place;
  const totalFletes = orden.shipments.reduce((s, e) => s + (Number(e.freight_cost) || 0), 0);
  const opciones = productos
    .filter((p) => p.active && p.type !== "KIT")
    .map((p) => ({ value: p.id, label: `${p.name} · ${p.sku}` }));
  const total = orden.lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0);
  const abierta = ESTADOS_ABIERTOS.includes(orden.status);
  const sinProducto = orden.lines.filter((l) => !l.product_id).length;

  return (
    <div className="max-w-4xl">
      <div className="mb-1 text-sm">
        <Link href="/compras" className="text-soft hover:text-rose-deep">
          ← Órdenes de compra
        </Link>
      </div>
      <PageTitle>Orden a {orden.supplier.name}</PageTitle>
      <Flash ok={ok} error={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-3 py-1 font-medium ${estadoOcClass(orden.status)}`}>
          {ESTADOS_OC[orden.status]}
        </span>
        <span className="text-soft">
          Pedida el {fmtDate(orden.order_date)}
          {orden.expected_date ? ` · entrega estimada ${fmtDate(orden.expected_date)}` : ""}
          {" · "}
          {orden.paid_pct == null ? "pago sin dato" : orden.paid_pct >= 100 ? "pagada" : `pagado ${fmtQty(orden.paid_pct)}%`}
          {total > 0 ? ` · total ${fmtMoney(total)}` : ""}
          {orden.created_by ? ` · cargó ${orden.created_by}` : ""}
        </span>
      </div>

      {abierta && can(user, "ingresos") && (
        <Card className="mb-4 border-blush">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">¿Llegó la mercadería?</h2>
              <p className="text-sm text-soft">
                Registrá el ingreso: se precarga con lo que falta recibir y la orden se actualiza sola.
                {sinProducto > 0 &&
                  ` ${sinProducto} ítem(s) no tienen producto del sistema: vinculalos abajo (Editar orden) para poder sumarlos al stock.`}
              </p>
            </div>
            <Link
              href={`/ingresos/nuevo?oc=${orden.id}`}
              className="rounded-lg bg-rose-deep px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper"
            >
              Recibir mercadería →
            </Link>
          </div>
        </Card>
      )}

      <Card className="mb-4">
        <h2 className="mb-2 font-semibold">Ítems</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Descripción</th>
                <th className={th}>Producto del sistema</th>
                <th className={th}>Tipo</th>
                <th className={th}>Pedido</th>
                <th className={th}>Recibido</th>
                <th className={th}>Costo unit.</th>
              </tr>
            </thead>
            <tbody>
              {orden.lines.map((l) => {
                const completo = l.quantity != null && Number(l.received_qty) >= Number(l.quantity);
                return (
                  <tr key={l.id} className="border-b border-blush-100">
                    <td className={td}>{l.description}</td>
                    <td className={`${td} text-soft`}>{l.product?.name ?? "—"}</td>
                    <td className={td}>{l.kind ?? "—"}</td>
                    <td className={td}>{l.quantity != null ? `${fmtQty(l.quantity)} ${l.unit ?? ""}` : "—"}</td>
                    <td className={`${td} ${completo ? "font-medium text-emerald-700" : ""}`}>
                      {Number(l.received_qty) ? fmtQty(l.received_qty) : "—"}
                    </td>
                    <td className={td}>{fmtMoney(l.unit_cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {orden.notes && <p className="mt-3 text-sm text-soft">Notas: {orden.notes}</p>}
      </Card>

      {orden.status !== "CANCELADA" && (
        <Card className="mb-4">
          <h2 className="mb-1 font-semibold">PDF para el proveedor</h2>
          <p className="mb-3 text-sm text-soft">
            Para adjuntar en el email: proveedor, fecha, entrega estimada y los ítems con sus cantidades. No salen lo recibido, los pagos, los fletes ni
            las notas de la orden.
          </p>
          <OrdenPdf
            id={orden.id}
            nombre={nombreArchivoOrden(orden)}
            notas={orden.notes}
            sinPrecio={orden.lines.filter((l) => l.unit_cost == null).length}
          />
        </Card>
      )}

      {veCheques && <PagoConCheques ordenId={orden.id} total={total} cheques={cheques} hoy={hoy} />}

      <Card className="mb-4">
        <h2 className="mb-1 font-semibold">Seguimiento de envíos</h2>
        <p className="mb-3 text-sm text-soft">
          Cada tramo de la mercadería: del proveedor a quien lo envasa, y de ahí al depósito. Es solo
          seguimiento: el stock entra cuando registrás el ingreso.
        </p>
        {orden.shipments.length > 0 ? (
          <ol className="mb-4 space-y-3 border-l-2 border-blush pl-4">
            {orden.shipments.map((e) => (
              <li key={e.id} className="relative">
                <span
                  className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                    e.status === "ENTREGADO" ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    {e.from_place} → {e.to_place}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      e.status === "ENTREGADO" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {e.status === "ENTREGADO" ? `Entregado ${fmtDate(e.delivered_date)}` : "En camino"}
                  </span>
                </div>
                <div className="text-sm text-soft">
                  Salió el {fmtDate(e.ship_date)}
                  {e.description ? ` · ${e.description}` : ""}
                  {e.carrier ? ` · flete: ${e.carrier}` : ""}
                  {e.freight_cost != null ? ` · ${fmtMoney(e.freight_cost)}` : ""}
                  {e.created_by ? ` · cargó ${e.created_by}` : ""}
                </div>
                {e.notes && <div className="text-sm text-soft">{e.notes}</div>}
                <div className="mt-1 flex flex-wrap gap-3">
                  {e.status === "EN_CAMINO" && (
                    <form action={marcarEnvioEntregado} className="flex items-center gap-2">
                      <input type="hidden" name="envio" value={e.id} />
                      <input type="hidden" name="orden" value={orden.id} />
                      <input type="date" name="fecha_entrega" defaultValue={hoy} aria-label="Fecha de entrega" className="rounded-lg border border-line px-2 py-1 text-xs" />
                      <SubmitButton className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800">
                        Marcar entregado
                      </SubmitButton>
                    </form>
                  )}
                  <form action={eliminarEnvio}>
                    <input type="hidden" name="envio" value={e.id} />
                    <input type="hidden" name="orden" value={orden.id} />
                    <SubmitButton className="px-1 py-1 text-xs text-soft hover:text-red-700">Eliminar</SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mb-4 text-sm text-soft">Todavía no se registró ningún envío.</p>
        )}
        {totalFletes > 0 && <p className="mb-3 text-sm">Fletes de esta orden: <b>{fmtMoney(totalFletes)}</b></p>}

        <details open={orden.shipments.length === 0 && abierta}>
          <summary className="cursor-pointer text-sm font-semibold text-rose-deep">+ Registrar envío</summary>
          <form action={registrarEnvio} className="mt-3 grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="orden" value={orden.id} />
            <datalist id="lugares">
              {lugares.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <div>
              <label className={label}>Fecha de salida *</label>
              <input type="date" name="fecha" required defaultValue={hoy} className={input} />
            </div>
            <div>
              <label className={label}>Desde *</label>
              <input type="text" name="desde" required list="lugares" defaultValue={ultimoDestino ?? orden.supplier.name} className={input} />
            </div>
            <div>
              <label className={label}>Hacia *</label>
              <input type="text" name="hacia" required list="lugares" placeholder="ej. One Pack, Depósito" className={input} />
            </div>
            <div>
              <label className={label}>Qué se envía</label>
              <input type="text" name="que" placeholder="ej. 120kg granel pro lash botox" className={input} />
            </div>
            <div>
              <label className={label}>Flete / transportista</label>
              <input type="text" name="flete" className={input} />
            </div>
            <div>
              <label className={label}>Costo del flete ($)</label>
              <input type="number" name="costo_flete" min="0" step="0.01" className={input} />
            </div>
            <div className="sm:col-span-3">
              <label className={label}>Notas</label>
              <input type="text" name="notas" placeholder="ej. lo envasan en monodosis blister x 4" className={input} />
            </div>
            <div className="sm:col-span-3">
              <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
                Registrar envío
              </SubmitButton>
            </div>
          </form>
        </details>
      </Card>

      {ingresos.length > 0 && (
        <Card className="mb-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Recepciones de esta orden ({ingresos.length})</h2>
            <span className={`text-xs font-medium ${ingresos.every((e) => e.remito_path) ? "text-emerald-700" : "text-amber-800"}`}>
              {ingresos.filter((e) => e.remito_path).length} de {ingresos.length} con foto del remito
            </span>
          </div>
          <div className="space-y-2">
            {ingresos.map((e) => (
              <div key={e.id} className={`rounded-xl border p-3 ${e.remito_path ? "border-line bg-white" : "border-amber-300 bg-amber-50"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <b>{fmtDate(e.entry_date)}</b>
                    <span className="text-sm text-soft">
                      {e.remito ? ` · remito ${e.remito}` : ""}
                      {e.invoice ? ` · factura ${e.invoice}` : ""}
                      {e.actor ? ` · cargó ${e.actor}` : ""}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-3 text-sm">
                    {e.remito_path && (
                      <a href={`/api/comprobantes/${e.id}?tipo=remito`} target="_blank" className="font-medium text-rose-deep hover:underline">
                        Ver remito →
                      </a>
                    )}
                    {e.invoice_path && (
                      <a href={`/api/comprobantes/${e.id}?tipo=factura`} target="_blank" className="font-medium text-rose-deep hover:underline">
                        Ver factura →
                      </a>
                    )}
                  </span>
                </div>
                <ul className="mt-1 text-sm">
                  {e.lines.map((l) => (
                    <li key={l.id}>
                      {fmtQty(l.quantity)} {l.product.unit} × {l.product.name}
                      {l.lot ? (
                        <span className="text-soft">
                          {" · lote "}
                          {puedeLote ? (
                            <Link href={`/lotes/${l.lot.id}`} className="text-rose-deep hover:underline" title="Ver o corregir el lote">
                              {l.lot.code}
                            </Link>
                          ) : (
                            l.lot.code
                          )}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {e.notes && <p className="mt-1 text-sm text-soft">📝 {e.notes}</p>}
                {can(user, "ingresos") && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-rose-deep">Editar datos (N° de remito, factura, notas)</summary>
                    <form action={editarDatosIngreso} className="mt-2 grid gap-2 rounded-lg bg-blush-50 p-2 sm:grid-cols-2">
                      <input type="hidden" name="ingreso" value={e.id} />
                      <input type="hidden" name="volver" value={`/compras/${orden.id}`} />
                      <div>
                        <label className={label}>N° remito</label>
                        <input name="remito" maxLength={80} defaultValue={e.remito ?? ""} className={input} />
                      </div>
                      <div>
                        <label className={label}>N° factura</label>
                        <input name="factura" maxLength={80} defaultValue={e.invoice ?? ""} className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={label}>Notas</label>
                        <textarea name="notas" rows={2} maxLength={1000} defaultValue={e.notes ?? ""} className={input} />
                      </div>
                      <p className="text-xs text-soft sm:col-span-2">
                        No cambia el stock. Las cantidades no se editan (si hay una diferencia se corrige con un ajuste). El lote se corrige tocando su código
                        arriba.
                      </p>
                      <div className="sm:col-span-2">
                        <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white">Guardar datos</SubmitButton>
                      </div>
                    </form>
                  </details>
                )}
                {can(user, "ingresos") && (
                  <details className="mt-2" open={!e.remito_path}>
                    <summary className="cursor-pointer text-xs font-medium text-rose-deep">
                      {e.remito_path ? "Reemplazar remito o adjuntar factura" : "Falta la foto del remito: adjuntala"}
                    </summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {(["remito", "factura"] as const).map((tipo) => {
                        const tiene = tipo === "remito" ? e.remito_path : e.invoice_path;
                        return (
                          <form key={tipo} action={adjuntarComprobante} className="flex flex-wrap items-end gap-2 rounded-lg bg-blush-50 p-2">
                            <input type="hidden" name="ingreso" value={e.id} />
                            <input type="hidden" name="tipo" value={tipo} />
                            <input type="hidden" name="volver" value={`/compras/${orden.id}`} />
                            <div className="min-w-0 flex-1">
                              <ArchivoComprobante name="archivo" label={tipo === "remito" ? "Foto del remito" : "Foto de la factura"} required />
                            </div>
                            <SubmitButton className="rounded-lg bg-rose-deep px-3 py-1.5 text-xs font-semibold text-white">
                              {tiene ? "Reemplazar" : "Adjuntar"}
                            </SubmitButton>
                          </form>
                        );
                      })}
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="mb-4">
        <details>
          <summary className="cursor-pointer font-semibold text-rose-deep">Editar orden</summary>
          <div className="mt-4">
            <OrdenForm orden={orden} proveedores={proveedores} productos={opciones} />
          </div>
        </details>
      </Card>

      {ingresos.length === 0 && (
        <Card className="border-red-200">
          <details>
            <summary className="cursor-pointer font-semibold text-red-800">Eliminar orden</summary>
            <p className="mb-3 mt-2 text-sm text-soft">
              Solo si se cargó por error. Si la orden se cayó, mejor cambiá el estado a Cancelada.
            </p>
            <form action={eliminarOrden}>
              <input type="hidden" name="orden" value={orden.id} />
              <SubmitButton className="rounded-lg bg-red-700 px-5 py-2.5 font-semibold text-white hover:bg-red-800">
                Eliminar definitivamente
              </SubmitButton>
            </form>
          </details>
        </Card>
      )}
    </div>
  );
}

const claseEstado: Record<string, string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  PROPUESTO: "bg-sky-100 text-sky-800",
  PAGADO: "bg-emerald-100 text-emerald-800",
  ANULADO: "bg-gray-100 text-gray-500 line-through",
};

// forma de pago: cheques vinculados a la orden. El % pagado de la orden se actualiza solo
// cuando un cheque se marca como pagado (acá o en Cheques).
function PagoConCheques({
  ordenId,
  total,
  cheques,
  hoy,
}: {
  ordenId: string;
  total: number;
  cheques: Cheque[];
  hoy: string;
}) {
  const vivos = cheques.filter((c) => c.status !== "ANULADO" && c.status !== "PROPUESTO");
  const enCheques = vivos.reduce((s, c) => s + c.amount, 0);
  const pagado = vivos.filter((c) => c.status === "PAGADO").reduce((s, c) => s + c.amount, 0);
  const back = `/compras/${ordenId}`;
  return (
    <Card className="mb-4">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Forma de pago: cheques</h2>
        <Link href="/cheques" className="text-sm text-rose-deep hover:underline">
          Ver en Cheques →
        </Link>
      </div>
      {cheques.length > 0 ? (
        <>
          <p className="mb-2 text-sm">
            Pagado <b>{fmtMoney(pagado)}</b> de <b>{fmtMoney(enCheques)}</b> en cheques
            {enCheques > 0 && <> ({fmtQty(Math.round((pagado / enCheques) * 1000) / 10)}%)</>}
            {total > 0 && Math.abs(total - enCheques) >= 1 && (
              <span className="text-soft"> · total de los ítems de la orden: {fmtMoney(total)}</span>
            )}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Vencimiento</th>
                  <th className={th}>Concepto</th>
                  <th className={`${th} text-right`}>Importe</th>
                  <th className={th}>Estado</th>
                  <th className={th}>Banco / N.º</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {cheques.map((c) => (
                  <tr key={c.id} className={`border-b border-blush-100 ${c.status === "PENDIENTE" && c.due_date < hoy ? "bg-red-50" : ""}`}>
                    <td className={`${td} whitespace-nowrap font-medium`}>{fmtDate(c.due_date)}</td>
                    <td className={td}>{c.concept}</td>
                    <td className={`${td} whitespace-nowrap text-right font-medium`}>{fmtMoney(c.amount)}</td>
                    <td className={td}>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${claseEstado[c.status]}`}>{ESTADO_CHEQUE_LABEL[c.status]}</span>
                    </td>
                    <td className={`${td} text-soft`}>{[c.bank, c.number && `N.º ${c.number}`].filter(Boolean).join(" · ") || "—"}</td>
                    <td className={td}>
                      {c.status === "PENDIENTE" && (
                        <form action={cambiarEstadoCheque}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="estado" value="PAGADO" />
                          <input type="hidden" name="back" value={back} />
                          <SubmitButton className="rounded-md border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50">
                            Se debitó
                          </SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-soft">
            Cuando un cheque se debita, tocá <b>Se debitó</b> (acá o en Cheques → Pagado) y el % pagado de la orden se actualiza solo. Para
            corregir o anular un cheque, hacelo desde Cheques.
          </p>
        </>
      ) : (
        <p className="mb-2 text-sm text-soft">Todavía no hay cheques cargados para esta orden.</p>
      )}

      <details className="mt-3" open={cheques.length === 0}>
        <summary className="cursor-pointer text-sm font-medium text-rose-deep">+ Cargar cheques de esta orden</summary>
        <form action={crearChequesOrden} className="mt-3 space-y-3 rounded-lg bg-blush-50 p-3">
          <input type="hidden" name="orden" value={ordenId} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className={label}>Banco (opcional)</label>
              <input type="text" name="banco" className={input} />
            </div>
            <div>
              <label className={label}>Estado</label>
              <select name="estado" defaultValue="PENDIENTE" className={input}>
                <option value="PENDIENTE">Pendiente (emitido, falta debitar)</option>
                <option value="PROPUESTO">Propuesto (todavía no se emitió)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={label}>Concepto (opcional)</label>
            <input type="text" name="concepto" placeholder="Si lo dejás vacío: OC + el primer ítem de la orden" className={input} />
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-[10.5rem_1fr_1fr] gap-2 text-xs font-medium text-soft">
              <span>Fecha del cheque</span>
              <span>Importe ($)</span>
              <span>N.º de cheque (opcional)</span>
            </div>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="grid grid-cols-[10.5rem_1fr_1fr] gap-2">
                <input type="date" name={`fecha_${i}`} aria-label={`Fecha del cheque ${i + 1}`} className={input} />
                <input type="text" name={`importe_${i}`} inputMode="decimal" placeholder="ej. 5.000.000" aria-label={`Importe del cheque ${i + 1}`} className={input} />
                <input type="text" name={`numero_${i}`} aria-label={`Número del cheque ${i + 1}`} className={input} />
              </div>
            ))}
            <p className="text-xs text-soft">Completá un renglón por cheque con la fecha que dice el cheque, el importe y el número. Los renglones vacíos no se cargan.</p>
          </div>
          <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
            Cargar cheques
          </SubmitButton>
        </form>
      </details>
    </Card>
  );
}
