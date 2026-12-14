import { db } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomUUID } from "crypto";
import { requireSection, vePreventa } from "@/lib/auth";
import { getPreventasDePedido, pendiente as pendientePreventa } from "@/lib/preventa";
import { BotonPdf } from "@/components/boton-pdf";
import { nombreArchivoRemito } from "@/lib/remito-pedido";
import { getDisponibles, getPedidoWix, getRevisionesPedido, pendientesItem, reembolsablesItem } from "@/lib/wix/queries";
import { getWixSettings } from "@/lib/wix/processor";
import { actualizarPedidoDesdeWix, guardarSeguimiento, marcarEntregaPedido, marcarPedidoRevisado, procesarPedido, reembolsarPedido, resolverReembolsoPos } from "@/lib/wix/actions";
import { fmtDateTime, fmtMoney, fmtQty } from "@/lib/types";
import { transferirDelStoreParaPedido } from "@/lib/actions";
import { Card, Flash, PageTitle, input, th, td } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { marcarAvisoCliente } from "@/lib/pedidos-aviso-actions";
import { mensajeRetiro, telefonoWhatsApp } from "@/lib/whatsapp";
import { BotonWhatsApp } from "@/components/boton-whatsapp";
import { esDemorado } from "@/lib/pedidos-listos";
import { getFeriados } from "@/lib/feriados";
import { badgeEntrega, badgeEstado, demorado, metodoEntrega } from "@/components/pedido-badge";
import { getPedidosEnEspera } from "@/lib/pedidos-espera";
import { ponerEnEspera, quitarEspera } from "@/lib/pedidos-espera-actions";

export const dynamic = "force-dynamic";

export default async function PedidoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireSection("pedidos");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await getPedidoWix(id);
  if (!r) notFound();
  const { pedido: p, items, fulfillments, reembolsos } = r;
  const [settings, revisiones, feriados, preventas] = await Promise.all([
    getWixSettings(),
    getRevisionesPedido(id),
    getFeriados(),
    p.channel_type === "POS" ? Promise.resolve([]) : getPreventasDePedido(p.number),
  ]);
  const puedeRevisar = user.role === "ADMIN" || user.role === "MANAGER";
  const disp = p.location?.id ? await getDisponibles(p.location.id, items.flatMap((i) => i.reservations.map((x) => x.product.id))) : new Map();
  const pendientes = items.map((i) => ({ item: i, pend: pendientesItem(i) })).filter((x) => x.pend > 0);
  // editado en Wix después de armar: unidades que hay que sacar del paquete (vuelven al stock al rearmar)
  const aSacar = items.flatMap((i) => i.reservations.filter((rv) => Number(rv.to_return) > 0).map((rv) => ({ item: i, rv })));
  const puedeProcesar = (p.state === "RESERVED" || p.state === "PARTIAL") && (pendientes.length > 0 || aSacar.length > 0);
  // hay stock para este pedido, pero no alcanza para todos los reservados: se procesa con confirmación
  const faltante = puedeProcesar ? await faltanteAlProcesar(p.id) : [];
  const ENTREGA: Record<number, string> = { 1: "moto", 2: "correo", 3: "retiro" };
  // falta en el Depósito (donde se arman los pedidos) y hay en el Store: se trae desde acá
  const traerDelStore = puedeProcesar ? await faltaQueHayEnStore(p.location?.id ?? null, settings.location_store, items) : [];
  // armado y listo: falta que salga (despacho o retiro por el local); el botón principal sigue el método de Wix
  const puedeEntregar = p.state === "PROCESSED" && p.channel_type !== "POS" && !p.delivery_status && aSacar.length === 0;
  const esRetiro = metodoEntrega(p).clave === "RETIRO";
  // teléfono de la clienta (de Wix) para el aviso por WhatsApp de "listo para retirar"
  const telWhatsApp =
    puedeEntregar && esRetiro && !p.customer_notified_at
      ? await db()
          .from("channel_orders")
          .select("fact:raw->billingInfo->contactDetails->>phone, recibe:raw->recipientInfo->contactDetails->>phone, envio:raw->shippingInfo->logistics->shippingDestination->contactDetails->>phone")
          .eq("id", p.id)
          .maybeSingle()
          .then(({ data }) => {
            const t = data as { fact: string | null; recibe: string | null; envio: string | null } | null;
            return telefonoWhatsApp(t?.recibe) ?? telefonoWhatsApp(t?.envio) ?? telefonoWhatsApp(t?.fact);
          })
      : null;
  const envioWix = ({ MOTO: "MOTOMENSAJERÍA", CORREO: "CORREO ARGENTINO" } as Record<string, string>)[metodoEntrega(p).clave];
  // si el botón no coincide con cómo se cargó el pedido en Wix, el cartel lo avisa fuerte
  const confirmarEntrega = (e: "DISPATCHED" | "PICKED_UP") =>
    e === "DISPATCHED" && esRetiro
      ? "ATENCIÓN: este pedido está cargado en Wix como RETIRO EN SUCURSAL (la clienta lo pasa a buscar por el local).\n\n¿Seguro que querés marcarlo como DESPACHADO?\n\nSi la clienta lo retiró, tocá Cancelar y usá \"Marcar como retirado\"."
      : e === "PICKED_UP" && envioWix
        ? `ATENCIÓN: este pedido está cargado en Wix para ENVÍO POR ${envioWix}.\n\n¿Seguro que querés marcarlo como RETIRADO?\n\nSi salió por correo o moto, tocá Cancelar y usá "Marcar como despachado".`
        : e === "DISPATCHED"
          ? "¿Confirmás que el pedido salió (despachado)?"
          : "¿Confirmás que la clienta lo retiró?";
  // reembolso en el POS de una venta ya descontada: lo resuelve quien está en el local
  const reembolsoPos =
    p.channel_type === "POS" && p.state === "PROCESSED" && !p.refund_resolution && (p.payment_status === "FULLY_REFUNDED" || p.wix_status === "CANCELED");
  // seguimiento de Correo Argentino: no aplica a moto, retiro ni ventas del local
  const llevaSeguimiento = p.channel_type !== "POS" && !["MOTO", "RETIRO"].includes(metodoEntrega(p).clave);
  const puedeSeguimiento = p.channel_type !== "POS" && (p.state === "PROCESSED" || p.state === "PARTIAL") && (llevaSeguimiento || !!p.tracking_number);
  const siteId = process.env.WIX_SITE_ID;
  const canal = p.channel_type === "POS" ? "Local (POS)" : p.channel_type === "BACKOFFICE_MERCHANT" ? "Manual en Wix" : "Tienda web";
  // reembolso de lo ya armado (pedidos web): total o parcial, por producto
  const aReembolsar = items.map((i) => ({ item: i, max: reembolsablesItem(i) })).filter((x) => x.max > 0);
  const puedeReembolsar =
    puedeRevisar && p.channel_type !== "POS" && (p.state === "PROCESSED" || p.state === "PARTIAL") && aSacar.length === 0 && aReembolsar.length > 0;
  const reembolsosPorItem = new Map<string, typeof reembolsos>();
  for (const x of reembolsos) reembolsosPorItem.set(x.item_id, [...(reembolsosPorItem.get(x.item_id) ?? []), x]);
  const panelReembolso = puedeReembolsar && (
    <details className="group open:basis-full">
      <summary className="cursor-pointer list-none rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-800 hover:bg-red-50 group-open:inline-block">
        Reembolso
      </summary>
      <form action={reembolsarPedido} className="mt-2 rounded-lg border border-red-200 bg-white p-3 text-sm">
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="batch" value={randomUUID()} />
        <p className="text-xs text-soft">
          Primero hacé el reembolso en Wix (la plata se devuelve ahí). Acá se registra qué pasa con el stock. Para un reembolso parcial, cambiá las cantidades.
        </p>
        <table className="mt-2 w-full">
          <tbody>
            {aReembolsar.map(({ item, max }) => (
              <tr key={item.id} className="border-b border-blush-100">
                <td className="py-1.5 pr-2">{item.name ?? item.external_sku}</td>
                <td className="whitespace-nowrap py-1.5 text-right">
                  <input type="number" name={`reembolso_${item.id}`} min={0} max={max} step="1" defaultValue={max} className={`${input} w-20`} />
                  <span className="ml-1 text-xs text-soft">de {fmtQty(max)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <fieldset className="mt-3 space-y-1">
          <legend className="font-medium">¿El producto vuelve al stock?</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="vuelve" value="si" defaultChecked /> Sí, vuelve al Depósito (se revierte la venta)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="vuelve" value="no" /> No vuelve (fallado, se lo quedó la clienta): el stock no se toca
          </label>
        </fieldset>
        <SubmitButton
          confirmar="¿Confirmás el reembolso? Se va a registrar con tu usuario."
          className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
        >
          Confirmar reembolso
        </SubmitButton>
      </form>
    </details>
  );
  // en espera: no se despacha a propósito (ej. espera otro producto para mandar todo junto)
  const puedeEsperar = p.channel_type !== "POS" && ["RESERVED", "PARTIAL", "PROCESSED"].includes(p.state) && !p.delivery_status;
  const [espera, productosActivos] = puedeEsperar
    ? await Promise.all([
        p.hold_since ? getPedidosEnEspera().then((l) => l.find((x) => x.id === p.id) ?? null) : Promise.resolve(null),
        db().from("products").select("id, name").eq("active", true).order("name").then((r) => (r.data ?? []) as { id: string; name: string }[]),
      ])
    : [null, [] as { id: string; name: string }[]];
  const nombreProducto = new Map(productosActivos.map((x) => [x.id, x.name]));
  const esperadosActuales = (p.hold_products ?? []).map((pid) => nombreProducto.get(pid) ?? "");
  const formEspera = (editar: boolean) => (
    <form action={ponerEnEspera} className="mt-2 space-y-2 text-sm">
      <input type="hidden" name="id" value={p.id} />
      <label className="block">
        <span className="text-xs text-soft">¿Por qué espera?</span>
        <input
          name="motivo"
          required
          minLength={3}
          maxLength={300}
          defaultValue={editar ? (p.hold_reason ?? "") : ""}
          placeholder="ej. Espera ingreso de Paso 1 y 2 para mandar todo junto"
          className={`${input} w-full`}
        />
      </label>
      <div>
        <span className="text-xs text-soft">Producto que se espera (opcional): cuando entre al {p.location?.name ?? "Depósito"} te avisa</span>
        <div className="mt-1 grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              type="search"
              name="producto"
              list="productos-espera"
              defaultValue={editar ? (esperadosActuales[i] ?? "") : ""}
              placeholder="Buscar producto…"
              className={`${input} w-full`}
            />
          ))}
        </div>
        <datalist id="productos-espera">
          {productosActivos.map((x) => (
            <option key={x.id} value={x.name} />
          ))}
        </datalist>
      </div>
      <SubmitButton className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800">
        {editar ? "Guardar cambios" : "⏸ Poner en espera"}
      </SubmitButton>
    </form>
  );
  const porItem = new Map<string, typeof fulfillments>();
  for (const f of fulfillments) porItem.set(f.item_id, [...(porItem.get(f.item_id) ?? []), f]);

  return (
    <div>
      <PageTitle>Pedido #{p.number ?? "—"}</PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/pedidos" className="text-sm text-rose-deep hover:underline">← Pedidos</Link>
        {p.channel_type !== "POS" && (
          <BotonPdf
            href={`/api/pedidos/${p.id}/remito`}
            nombre={nombreArchivoRemito({ numero: p.number ?? p.id })}
            className="rounded-lg border border-rose-deep px-3 py-1.5 text-sm font-semibold text-rose-deep hover:bg-blush-50 disabled:opacity-60"
          >
            📄 Descargar remito
          </BotonPdf>
        )}
      </div>

      {reembolsoPos && (
        <Card className="mt-3 border-amber-300 bg-amber-50">
          <p className="text-sm"><b className="text-amber-900">⚠ Reembolsado en el POS.</b> ¿El producto volvió al Store?</p>
          <p className="mt-1 text-xs text-amber-800">
            Si volvió, la venta se revierte y el producto vuelve al stock del Store. Si no volvió (ej. estaba fallado y se tiró), el stock no se toca.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <form action={resolverReembolsoPos}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="volvio" value="si" />
              <SubmitButton className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                Volvió al Store
              </SubmitButton>
            </form>
            <form action={resolverReembolsoPos}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="volvio" value="no" />
              <SubmitButton className="rounded-lg border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">
                No volvió
              </SubmitButton>
            </form>
          </div>
        </Card>
      )}
      {p.review_reason && !reembolsoPos && (
        <Card className="mt-3 border-amber-300 bg-amber-50">
          <p className="text-sm"><b className="text-amber-900">⚠ A revisar:</b> {p.review_reason}</p>
          {puedeRevisar ? (
            <form action={marcarPedidoRevisado} className="mt-2 flex flex-wrap items-center gap-2">
              <input type="hidden" name="pedido" value={p.id} />
              <input
                name="nota"
                required
                placeholder="¿Qué se hizo? ej. devolvió la clienta, revertido en Movimientos"
                className="min-w-[14rem] flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm"
              />
              <SubmitButton className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
                Marcar como revisado
              </SubmitButton>
            </form>
          ) : (
            <p className="mt-1 text-xs text-amber-800">Avisale a Yura, Mel o Joel para que lo resuelvan.</p>
          )}
        </Card>
      )}
      {traerDelStore.length > 0 && (
        <Card className="mt-3 border-amber-300 bg-amber-50">
          <p className="text-sm font-semibold text-amber-900">Falta en el Depósito y hay en el Store</p>
          {traerDelStore.map((t) => (
            <form key={t.productId} action={transferirDelStoreParaPedido} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <input type="hidden" name="pedido" value={p.id} />
              <input type="hidden" name="producto" value={t.productId} />
              <input type="hidden" name="desde" value={t.desde} />
              <input type="hidden" name="hacia" value={t.hacia} />
              <input type="hidden" name="idem" value={randomUUID()} />
              <span className="min-w-[12rem] flex-1">
                <b>{t.nombre}</b>: faltan {fmtQty(t.falta)} en el Depósito, hay {fmtQty(t.enStore)} en el Store.
              </span>
              <input type="number" name="cantidad" min="1" max={t.enStore} step="any" defaultValue={t.sugerido} className="w-20 rounded-lg border border-line bg-white px-3 py-2 text-sm" />
              <SubmitButton
                confirmar={`¿Transferir ${fmtQty(t.sugerido)} de ${t.nombre} del Store al Depósito? (podés cambiar la cantidad antes)`}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Transferir del Store
              </SubmitButton>
            </form>
          ))}
          <p className="mt-2 text-xs text-amber-800">
            Queda como transferencia con el N° de pedido y tu usuario. Después armá el pedido normal y marcá el aviso como revisado.
          </p>
        </Card>
      )}
      {revisiones.length > 0 && (
        <details className="mt-3 rounded-xl border border-blush-100 bg-white p-3 text-sm">
          <summary className="cursor-pointer font-medium">Revisiones ({revisiones.length})</summary>
          <ul className="mt-2 space-y-2">
            {revisiones.map((r) => (
              <li key={r.id} className="rounded-lg bg-blush-50 p-2">
                <div className="text-xs text-soft">
                  ✓ {r.reviewed_by} · {fmtDateTime(r.reviewed_at)}
                </div>
                <div>
                  <span className="text-soft">Aviso:</span> {r.reason}
                </div>
                <div>
                  <span className="text-soft">Qué se hizo:</span> {r.note}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {demorado(p, feriados) && (
        <Card className="mt-3 border-red-300 bg-red-50">
          <p className="text-sm font-medium text-red-800">Pagado hace más de 3 días hábiles y todavía no se procesó.</p>
        </Card>
      )}
      {p.payment_status === "PARTIALLY_PAID" && !p.delivery_status && (
        <Card className="mt-3 border-amber-300 bg-amber-50">
          <p className="text-sm">
            <b className="text-amber-900">💰 Pago parcial:</b> pagó <b>{fmtMoney(Number(p.pago_parcial_pagado ?? 0))}</b>, falta
            cobrar <b>{fmtMoney(Number(p.pago_parcial_saldo ?? 0))}</b>.
          </p>
          <p className="mt-1 text-xs text-amber-800">
            La mercadería queda reservada igual. Se puede armar, pero <b>no se entrega hasta que pague el resto</b>. Cuando se registra el pago en Wix, el pedido pasa a pagado solo.
          </p>
        </Card>
      )}
      {!settings.enabled && (
        <Card className="mt-3 border-amber-200">
          <p className="text-sm text-amber-800">La integración con Wix está <b>desconectada</b>: al procesar se descuenta el stock pero Wix no se entera.</p>
        </Card>
      )}

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-soft">Estado</dt><dd>{badgeEstado(p)}</dd>
            <dt className="text-soft">Canal</dt><dd>{canal}{p.wholesale && <span className="ml-2 rounded-full bg-rose-deep px-2 py-0.5 text-xs font-semibold text-white">Mayorista</span>}</dd>
            <dt className="text-soft">Entrega</dt><dd>{badgeEntrega(p)}{p.envio_titulo && p.channel_type !== "POS" && <span className="ml-2 text-xs text-soft">{p.envio_titulo.trim()}</span>}</dd>
            <dt className="text-soft">Cliente</dt><dd>{p.customer ?? "—"}{p.email && <span className="text-soft"> · {p.email}</span>}</dd>
            <dt className="text-soft">Fecha</dt><dd>{p.ordered_at ? fmtDateTime(p.ordered_at) : "—"}</dd>
            <dt className="text-soft">Total</dt><dd>{fmtMoney(p.total)} {p.currency ?? ""}</dd>
            <dt className="text-soft">Sale de</dt><dd>{p.location?.name ?? "—"}</dd>
          </dl>
        </Card>
        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-soft">En Wix</dt><dd>{p.wix_status ?? "—"} · pago {p.payment_status ?? "—"} · {p.fulfillment_status ?? "—"}</dd>
            <dt className="text-soft">Pagado</dt><dd>{p.paid_at ? fmtDateTime(p.paid_at) : "—"}</dd>
            <dt className="text-soft">Procesado</dt><dd>{p.processed_at ? `${fmtDateTime(p.processed_at)} por ${p.processed_by}` : "—"}</dd>
            {p.refund_resolution && p.refund_resolved_at && (
              <>
                <dt className="text-soft">Reembolso</dt>
                <dd>
                  {p.refund_resolution === "RETURNED" ? "Volvió al Store" : "No volvió al Store"}
                  <span className="text-soft"> · {fmtDateTime(p.refund_resolved_at)} por {p.refund_resolved_by}</span>
                </dd>
              </>
            )}
            {(p.tracking_number || puedeSeguimiento) && (
              <>
                <dt className="text-soft">Seguimiento</dt>
                <dd>
                  {p.tracking_number ? (
                    <>
                      <span className="font-mono">{p.tracking_number}</span>
                      {p.tracking_synced ? (
                        <span className="ml-2 text-xs text-emerald-700">✓ en Wix</span>
                      ) : (
                        <span className="ml-2 text-xs text-amber-700" title={p.tracking_error ?? ""}>
                          pendiente de mandar a Wix{p.tracking_error ? `: ${p.tracking_error}` : ""}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-soft">—</span>
                  )}
                  {puedeSeguimiento && (
                    <form action={guardarSeguimiento} className="mt-1 flex flex-wrap gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <input name="seguimiento" required maxLength={100} placeholder="N° de Correo Argentino" defaultValue={p.tracking_number ?? ""} className="min-w-[12rem] flex-1 rounded-lg border border-line bg-white px-2 py-1 font-mono text-xs" />
                      <SubmitButton className="rounded-lg border border-line px-3 py-1 text-xs font-medium hover:bg-blush-50">
                        {p.tracking_number ? "Cambiar" : "Cargar"}
                      </SubmitButton>
                    </form>
                  )}
                </dd>
              </>
            )}
            {p.delivered_at && (
              <>
                <dt className="text-soft">{p.delivery_status === "PICKED_UP" ? "Retirado" : "Despachado"}</dt>
                <dd>{fmtDateTime(p.delivered_at)} por {p.delivered_by}</dd>
              </>
            )}
            <dt className="text-soft">Wix</dt>
            <dd>
              {siteId ? (
                <a href={`https://manage.wix.com/dashboard/${siteId}/ecom-platform/order-details/${p.external_id}`} target="_blank" rel="noreferrer" className="text-rose-deep hover:underline">
                  Ver en el panel de Wix ↗
                </a>
              ) : (
                <span className="font-mono text-xs">{p.external_id}</span>
              )}
            </dd>
          </dl>
          <form action={actualizarPedidoDesdeWix} className="mt-2">
            <input type="hidden" name="id" value={p.id} />
            <SubmitButton className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium hover:bg-blush-50">Actualizar desde Wix</SubmitButton>
          </form>
        </Card>
      </div>

      {puedeEsperar && p.hold_since && (
        <Card className="mt-3 border-violet-300 bg-violet-50">
          <div id="espera" className="flex flex-wrap items-start justify-between gap-2">
            <div className="text-sm">
              <b className="text-violet-900">⏸ En espera:</b> {p.hold_reason}
              <div className="text-xs text-violet-800">
                Desde {fmtDateTime(p.hold_since)} · lo puso {p.hold_by}. No figura como demorado.
              </div>
            </div>
            <form action={quitarEspera}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton
                confirmar="¿Quitar la espera? El pedido vuelve a la lista normal (y si pasó más de 1 día hábil, figura como demorado)."
                className="rounded-lg border border-violet-400 bg-white px-4 py-2 text-sm font-semibold text-violet-900 hover:bg-violet-100"
              >
                Quitar espera
              </SubmitButton>
            </form>
          </div>
          {espera && espera.esperados.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {espera.esperados.map((e) => (
                <li key={e.id} className={`rounded-lg px-3 py-1.5 ${e.ingreso > 0 ? "bg-emerald-100 text-emerald-900" : "bg-white"}`}>
                  {e.ingreso > 0 ? "✅ Ya ingresó" : "Todavía no ingresó"} <b>{e.name}</b>
                  {e.ingreso > 0 && ` (${fmtQty(e.ingreso)} desde que se puso en espera)`}
                  <span className="text-xs"> · disponible ahora en {espera.location?.name ?? "el Depósito"}: {fmtQty(e.disponible)}</span>
                </li>
              ))}
            </ul>
          )}
          {espera?.yaIngreso && (
            <p className="mt-2 text-xs font-medium text-emerald-900">
              Si ya está todo, agregá lo que falta al paquete (pedido nuevo en Wix si lo compró aparte), quitá la espera y despachalo.
            </p>
          )}
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-violet-900 underline">Editar motivo o productos</summary>
            {formEspera(true)}
          </details>
        </Card>
      )}
      {puedeEsperar && !p.hold_since && (
        <details id="espera" className="mt-3 rounded-xl border border-violet-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-medium text-violet-900">
            ⏸ Poner en espera <span className="font-normal text-soft">(no se despacha todavía a propósito, ej. espera otro producto)</span>
          </summary>
          {formEspera(false)}
        </details>
      )}

      {puedeEntregar && (
        <Card className="mt-3 border-emerald-200 bg-emerald-50">
          {esRetiro && p.hold_since && !p.customer_notified_at && !espera?.todoIngreso && (
            <div className="mb-3 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-violet-900">
              ⏸ <b>En espera:</b> todavía no hay que avisarle a la clienta. Cuando entre todo lo que espera, el pedido vuelve a pedir el aviso.
            </div>
          )}
          {esRetiro && !(p.hold_since && !p.customer_notified_at && !espera?.todoIngreso) && (
            <div className={`mb-3 rounded-lg border px-3 py-2 text-sm ${p.customer_notified_at ? "border-emerald-200 bg-white" : esDemorado(p.processed_at, feriados) ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
              {p.customer_notified_at ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    ✅ <b>Clienta avisada</b> por {p.customer_notified_by} el {fmtDateTime(p.customer_notified_at)}. Falta que lo pase a buscar.
                  </span>
                  <form action={marcarAvisoCliente}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="deshacer" value="1" />
                    <SubmitButton className="text-xs text-soft underline hover:text-ink">Deshacer aviso</SubmitButton>
                  </form>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <b>{esDemorado(p.processed_at, feriados) ? "Hace más de 1 día hábil que está listo y" : "Todavía"} nadie le avisó a la clienta</b> que lo puede pasar a buscar.
                  </span>
                  <div className="flex flex-wrap items-start gap-2">
                    <BotonWhatsApp telefono={telWhatsApp} texto={mensajeRetiro(p.customer, p.number)} />
                    <form action={marcarAvisoCliente}>
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Avisé a la clienta</SubmitButton>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
          <p className="text-sm">
            <b className="text-emerald-900">Armado y listo.</b> Cuando salga del local, marcalo:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(esRetiro ? (["PICKED_UP", "DISPATCHED"] as const) : (["DISPATCHED", "PICKED_UP"] as const)).map((e, i) => (
              <form key={e} action={marcarEntregaPedido}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="entrega" value={e} />
                <SubmitButton
                  confirmar={confirmarEntrega(e)}
                  className={
                    i === 0
                      ? "rounded-lg bg-rose-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper"
                      : "rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium hover:bg-blush-50"
                  }
                >
                  {e === "DISPATCHED" ? "🚚 Marcar como despachado" : "🏬 Marcar como retirado"}
                </SubmitButton>
              </form>
            ))}
            {panelReembolso}
          </div>
          <p className="mt-2 text-xs text-soft">
            Despachado: salió por Correo Argentino, moto o se llevó a algún lugar. Retirado: la clienta lo pasó a buscar por el local.
          </p>
          {(esRetiro || envioWix) && (
            <p className="mt-1 text-xs font-medium text-emerald-900">
              En Wix se cargó {esRetiro ? "para retirar por el local" : `para envío por ${envioWix === "MOTOMENSAJERÍA" ? "moto" : "Correo Argentino"}`}: si la clienta cambió de idea, el sistema te va a pedir que lo confirmes.
            </p>
          )}
        </Card>
      )}
      {!puedeEntregar && puedeReembolsar && <Card className="mt-3">{panelReembolso}</Card>}
      {p.delivery_status && puedeRevisar && p.channel_type !== "POS" && (
        <form action={marcarEntregaPedido} className="mt-2">
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="entrega" value="deshacer" />
          <SubmitButton className="text-xs text-soft underline hover:text-ink">
            Deshacer {p.delivery_status === "PICKED_UP" ? "retirado" : "despachado"} (marcado por error)
          </SubmitButton>
        </form>
      )}

      <form action={procesarPedido}>
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="batch" value={randomUUID()} />
        <Card className="mt-3">
          <h2 className="mb-2 font-semibold">Productos</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>SKU Wix</th>
                  <th className={th}>Producto</th>
                  <th className={th}>Cant.</th>
                  <th className={th}>Descuenta</th>
                  <th className={th}>Disponible</th>
                  <th className={th}>Estado</th>
                  {puedeProcesar && <th className={th}>Armo ahora</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const pend = pendientesItem(it);
                  const hist = porItem.get(it.id) ?? [];
                  // línea sacada del pedido en Wix antes de reservarse: no descuenta nada
                  if (it.settled_action === "DESCARTADO" && it.reservations.length === 0) {
                    return (
                      <tr key={it.id} className="border-b border-blush-100 align-top text-soft">
                        <td className={`${td} font-mono text-xs line-through`}>{it.external_sku ?? "—"}</td>
                        <td className={`${td} line-through`}>{it.name ?? "—"}</td>
                        <td className={`${td} line-through`}>{fmtQty(it.quantity)}</td>
                        <td className={`${td} text-xs`} colSpan={puedeProcesar ? 4 : 3}>
                          {it.settled_note ?? "Descartado"}: no descuenta stock
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={it.id} className="border-b border-blush-100 align-top">
                      <td className={`${td} font-mono text-xs`}>{it.external_sku ?? "—"}</td>
                      <td className={td}>{it.name ?? "—"}</td>
                      <td className={`${td} font-semibold`}>{fmtQty(it.quantity)}</td>
                      <td className={`${td} text-xs`}>
                        {it.resolved
                          ? it.reservations.map((rv) => (
                              <div key={rv.id}>
                                {fmtQty(rv.quantity)} × {rv.product.name} <span className="text-soft">({rv.product.sku}{rv.sale_type === "WHOLESALE_SALE" ? " · mayorista" : ""})</span>
                              </div>
                            ))
                          : !it.note && p.state === "NEW"
                            ? <span className="text-soft">Se reserva cuando se pague</span>
                            : <span className="font-medium text-amber-800">{it.note ?? "Sin equivalencia"} · <Link href="/equivalencias" className="text-rose-deep hover:underline">cargar</Link></span>}
                        {it.resolved && it.reservations.length === 0 && <span className="text-soft">(vendido directo)</span>}
                      </td>
                      <td className={`${td} text-xs`}>
                        {it.reservations.map((rv) => {
                          const d = disp.get(rv.product.id);
                          const falta = d && d.available < 0;
                          return (
                            <div key={rv.id} className={falta ? "font-medium text-red-700" : ""}>
                              {d ? `${fmtQty(d.sellable)} (reserv. ${fmtQty(d.reserved)})` : "0"}
                            </div>
                          );
                        })}
                      </td>
                      <td className={`${td} text-xs`}>
                        {it.reservations.length > 0 && (
                          <div>
                            {pend > 0 ? <span className="font-medium text-amber-800">{fmtQty(pend)} pendiente(s)</span> : <span className="text-emerald-800">completo</span>}
                          </div>
                        )}
                        {hist.map((f) => (
                          <div key={f.id} className="text-soft">
                            {fmtQty(f.quantity)} · {f.actor} · {fmtDateTime(f.created_at)} {f.wix_synced ? "✓ Wix" : <span className="text-amber-800">(Wix pendiente)</span>}
                          </div>
                        ))}
                        {it.reservations.filter((rv) => Number(rv.to_return) > 0).map((rv) => (
                          <div key={rv.id} className="font-medium text-red-700">
                            Sacar del paquete: {fmtQty(rv.to_return)} {rv.product.name}
                          </div>
                        ))}
                        {(reembolsosPorItem.get(it.id) ?? []).map((x) => (
                          <div key={x.id} className="font-medium text-red-700">
                            Reembolso {fmtQty(x.quantity)} · {x.returned ? "volvió al Depósito" : "no volvió"} · {x.actor} · {fmtDateTime(x.created_at)}
                          </div>
                        ))}
                        {it.note && it.resolved && <div className="text-amber-800">{it.note}</div>}
                      </td>
                      {puedeProcesar && (
                        <td className={td}>
                          {pend > 0 && (
                            <input type="number" name={`item_${it.id}`} min={0} max={pend} step="1" defaultValue={pend} className={`${input} w-24`} />
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {puedeProcesar && aSacar.length > 0 && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
              <input type="hidden" name="devoluciones" value="1" />
              <b className="text-red-800">El pedido se editó en Wix: sacá del paquete</b>
              <ul className="mt-1 list-disc pl-5">
                {aSacar.map(({ rv }) => (
                  <li key={rv.id}>
                    {fmtQty(rv.to_return)} × {rv.product.name}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-red-800">Al marcar como procesado, esas unidades vuelven al stock del Depósito.</p>
            </div>
          )}
          {puedeProcesar && llevaSeguimiento && (
            <label className="mt-4 block max-w-md text-sm">
              <span className="font-medium">N° de seguimiento de Correo Argentino</span>
              <span className="ml-1 text-xs text-soft">(opcional, si ya lo tenés)</span>
              <input name="seguimiento" maxLength={100} defaultValue={p.tracking_number ?? ""} placeholder="ej. 00009056322A888LI42C901" className={`${input} mt-1 font-mono`} />
              <span className="mt-1 block text-xs text-soft">Se manda a Wix al procesar y a la clienta le llega el email con el número. Si no lo tenés, lo cargás después en este pedido.</span>
            </label>
          )}
          {puedeProcesar && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {faltante.length > 0 && (
                <div className="w-full rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                  <input type="hidden" name="forzar" value="1" />
                  <p className="font-semibold text-amber-900">No alcanza el stock para todos los pedidos reservados</p>
                  {faltante.map((f) => (
                    <div key={f.producto + f.ubicacion} className="mt-2">
                      <p>
                        <b>{f.producto}</b> en {f.ubicacion}: hay {fmtQty(f.vendibles)}, este pedido usa {fmtQty(f.propio)} y
                        otros pedidos esperan {fmtQty(f.otros)}. Si lo procesás, faltan {fmtQty(f.propio + f.otros - f.vendibles)} para:
                      </p>
                      <ul className="ml-4 mt-1 list-disc text-xs">
                        {f.pedidos.map((o) => (
                          <li key={o.number}>
                            #{o.number} {o.customer ?? ""} · {ENTREGA[o.delivery_rank] ?? "otro"} · {fmtQty(o.pend)} u.
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  <p className="mt-2 text-xs text-amber-900">
                    Procesalo si es más urgente (ej. sale en la moto de hoy). Los pedidos que queden sin stock pasan a
                    &quot;a revisar&quot; para avisarle a la clienta.
                  </p>
                </div>
              )}
              <SubmitButton
                confirmar={faltante.length ? `Al procesar este pedido quedan sin stock suficiente otros pedidos (${faltante.map((f) => f.producto).join(", ")}). ¿Confirmás que este es más urgente?` : undefined}
                className="rounded-lg bg-rose-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-deeper"
              >
                {faltante.length ? "Procesar igual (más urgente)" : "Marcar como procesado (armado)"}
              </SubmitButton>
              <span className="text-xs text-soft">
                Sale del stock con tu usuario. Si armás solo una parte, bajá las cantidades: el resto sigue reservado. Después lo
                marcás como despachado o retirado.
              </span>
            </div>
          )}
        </Card>
      </form>

      {preventas.length > 0 && (
        <Card className="mt-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Productos de preventa de este pedido</h2>
            {vePreventa(user) && (
              <Link href={`/preventa?estado=todas&q=${encodeURIComponent(p.number ?? "")}`} className="text-sm text-rose-deep hover:underline">
                Ver en Preventa →
              </Link>
            )}
          </div>
          <p className="mb-2 text-xs text-soft">
            Se cargaron en Preventa con el N° de este pedido (no están en Wix). Lo entregado ya se descontó del stock al entregar la preventa y va en el paquete y en el
            remito.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Producto</th>
                  <th className={th}>Pedido</th>
                  <th className={th}>Entregado</th>
                  <th className={th}>Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {preventas.flatMap((pv) =>
                  pv.lines.map((l) => (
                    <tr key={l.id} className="border-b border-blush-100">
                      <td className={td}>
                        {l.product.name} <span className="font-mono text-xs text-soft">{l.product.sku}</span>
                      </td>
                      <td className={`${td} font-semibold`}>{fmtQty(l.quantity)}</td>
                      <td className={td}>{Number(l.delivered) ? fmtQty(l.delivered) : "—"}</td>
                      <td className={`${td} font-semibold ${pendientePreventa(l) > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                        {pendientePreventa(l) > 0 ? fmtQty(pendientePreventa(l)) : "✓ entregado"}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

type Faltante = {
  producto: string;
  ubicacion: string;
  vendibles: number;
  propio: number;
  otros: number;
  pedidos: { number: string | null; customer: string | null; delivery_rank: number; pend: number }[];
};

async function faltanteAlProcesar(orderId: string): Promise<Faltante[]> {
  const { data, error } = await db().rpc("wix_faltante_al_procesar", { p_order_id: orderId });
  if (error) return [];
  return ((data ?? []) as Faltante[]).map((f) => ({ ...f, vendibles: Number(f.vendibles), propio: Number(f.propio), otros: Number(f.otros) }));
}

async function faltaQueHayEnStore(
  deposito: string | null,
  store: string | null,
  items: { reservations: { status: string; product: { id: string; name: string } }[] }[]
) {
  if (!deposito || !store || deposito === store) return [];
  const prods = new Map<string, string>();
  for (const i of items) for (const r of i.reservations) if (r.status === "ACTIVE") prods.set(r.product.id, r.product.name);
  if (!prods.size) return [];
  const ids = [...prods.keys()];
  const [dep, sto] = await Promise.all([getDisponibles(deposito, ids), getDisponibles(store, ids)]);
  return ids.flatMap((id) => {
    const d = dep.get(id);
    const falta = d ? Math.max(0, d.reserved - d.sellable) : 0;
    const enStore = Math.max(0, sto.get(id)?.available ?? 0);
    const sugerido = Math.min(falta, enStore);
    return sugerido > 0 ? [{ productId: id, nombre: prods.get(id)!, falta, enStore, sugerido, desde: store, hacia: deposito }] : [];
  });
}
