import Link from "next/link";
import { requireRole, requireSection } from "@/lib/auth";
import { getWixSettings } from "@/lib/wix/processor";
import { getSaludWix } from "@/lib/wix/salud";
import { PanelSaludWix } from "@/components/salud-wix";
import { wixConfigurado } from "@/lib/wix/client";
import { contarEventos, getEventosWix, resumenEquivalenciasWix } from "@/lib/wix/queries";
import { cambiarOpcionesWix, cambiarPulsador, guardarCupoWeb, quitarCupoWeb, conciliarStockWix, mapearCatalogoWix, probarConexionWix, publicarTodoElStock, reintentarEvento, sincronizarAhora } from "@/lib/wix/actions";
import { getCuposVigentes } from "@/lib/wix/cupos";
import { db } from "@/lib/db";
import { fmtDateTime, fmtQty } from "@/lib/types";
import { IrAlDetalle } from "@/components/ir-al-detalle";
import { Card, Flash, PageTitle, Stat, input, label, th, td } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export const dynamic = "force-dynamic";

const btn = "rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium hover:bg-blush-50";

export default async function WixPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; ev?: string }> }) {
  await requireSection("wix");
  await requireRole("ADMIN");
  const sp = await searchParams;
  // detalle de las tarjetas: solo los eventos pendientes o con error
  const ev = sp.ev === "pendientes" || sp.ev === "error" ? sp.ev : null;
  const [s, eventos, conteo, eq, salud, cupos, sinMapear, ultimaDif] = await Promise.all([getWixSettings(), getEventosWix(60, ev === "pendientes" ? ["PENDING", "PAUSED"] : ev === "error" ? ["ERROR"] : undefined), contarEventos(), resumenEquivalenciasWix(), getSaludWix(), getCuposVigentes(),
    db().from("channel_skus").select("id, external_sku, label").eq("active", true).is("wix_product_id", null).order("external_sku").then((r) => r.data ?? []),
    db().from("audit_logs").select("at, detail").eq("action", "wix:inventory_diff").order("at", { ascending: false }).limit(1).maybeSingle().then((r) => r.data as { at: string; detail: { diferencias?: { sku: string; wix: number | null; melania: number }[] } } | null),
  ]);
  // nombre del producto, lo que muestra Wix en el SKU del cupo y cuántos SKU más quedan en 0
  const infoCupo = new Map<string, { nombre: string; enWix: number | null; otros: number }>();
  if (cupos.length) {
    const pids = cupos.map((c) => c.product_id);
    const [prods, lineas] = await Promise.all([
      db().from("products").select("id, name").in("id", pids),
      db().from("channel_sku_lines").select("product_id, sku:channel_skus(external_sku, active, publish_stock, wix_last_qty)").in("product_id", pids),
    ]);
    for (const c of cupos) {
      const ls = ((lineas.data ?? []) as unknown as { product_id: string; sku: { external_sku: string; active: boolean; publish_stock: boolean; wix_last_qty: number | null } | null }[]).filter(
        (l) => l.product_id === c.product_id && l.sku?.active && l.sku.publish_stock
      );
      const propio = ls.find((l) => l.sku!.external_sku.toUpperCase() === c.sku.toUpperCase());
      infoCupo.set(c.product_id, {
        nombre: (prods.data ?? []).find((p) => p.id === c.product_id)?.name ?? "Producto",
        enWix: propio?.sku?.wix_last_qty != null ? Number(propio.sku.wix_last_qty) : null,
        otros: ls.length - (propio ? 1 : 0),
      });
    }
  }
  const configurado = wixConfigurado();
  const pausados = conteo.PAUSED ?? 0;

  return (
    <div>
      <PageTitle>Integración Wix</PageTitle>
      <Flash ok={sp.ok} error={sp.error} />

      <Card className={`border-2 ${s.enabled ? "border-emerald-300" : "border-red-300"}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-lg font-semibold">{s.enabled ? "🟢 Conectado a Wix" : "🔴 Desconectado de Wix"}</p>
            <p className="mt-1 max-w-xl text-sm text-soft">
              {s.enabled
                ? "Los pedidos pagados se reservan solos, las ventas del POS se descuentan del Store y el disponible se publica en Wix."
                : "Nada entra ni sale de Wix. Los eventos que lleguen quedan guardados; al reconectar elegís si se procesan o se descartan. Mientras tanto, las ventas del local se cargan a mano (Store → Venta)."}
            </p>
            {!s.enabled && s.paused_at && (
              <p className="mt-1 text-xs text-soft">Desconectado por {s.paused_by} el {fmtDateTime(s.paused_at)}: {s.paused_reason}</p>
            )}
            {s.activated_at && <p className="mt-1 text-xs text-soft">Activado por primera vez el {fmtDateTime(s.activated_at)} (pedidos anteriores se ignoran).</p>}
            {!configurado && <p className="mt-2 text-sm font-medium text-red-700">Faltan las variables WIX_* en el servidor: la conexión no va a funcionar.</p>}
          </div>
          <form action={cambiarPulsador} className="w-full max-w-sm space-y-2">
            {s.enabled ? (
              <>
                <input type="hidden" name="accion" value="desconectar" />
                <label className={label}>Motivo (obligatorio)</label>
                <input name="motivo" className={input} placeholder="Ej. está descontando mal el Mousse" required />
                <SubmitButton className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
                  ⏻ Desconectar de Wix (emergencia)
                </SubmitButton>
              </>
            ) : (
              <>
                <input type="hidden" name="accion" value="conectar" />
                {pausados > 0 && (
                  <div className="rounded-lg bg-amber-50 p-2 text-sm">
                    <p className="mb-1 font-medium text-amber-900">{pausados} evento(s) llegaron mientras estaba desconectado:</p>
                    <label className="block"><input type="radio" name="pausados" value="procesar" defaultChecked /> Procesarlos ahora (reserva/descuenta lo que falte)</label>
                    <label className="block"><input type="radio" name="pausados" value="descartar" /> Descartarlos (ya lo cargué a mano)</label>
                  </div>
                )}
                <SubmitButton className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                  ⏻ Conectar con Wix
                </SubmitButton>
              </>
            )}
          </form>
        </div>
      </Card>

      <PanelSaludWix s={salud} />

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Eventos pendientes" value={(conteo.PENDING ?? 0) + pausados} alert={(conteo.PENDING ?? 0) + pausados > 0} hint={(conteo.PENDING ?? 0) + pausados > 0 ? undefined : "Nada pendiente"} href={(conteo.PENDING ?? 0) + pausados > 0 ? "/wix?ev=pendientes#eventos" : undefined} activa={ev === "pendientes"} />
        <Stat label="Eventos con error" value={conteo.ERROR ?? 0} alert={(conteo.ERROR ?? 0) > 0} hint={conteo.ERROR ? undefined : "Sin errores"} href={conteo.ERROR ? "/wix?ev=error#eventos" : undefined} activa={ev === "error"} />
        <Stat label="SKU mapeados en Wix" value={`${eq.mapeadas}/${eq.total}`} alert={eq.mapeadas < eq.total} hint={eq.mapeadas < eq.total ? `Faltan ${eq.total - eq.mapeadas}` : "Todos vinculados"} href={eq.mapeadas < eq.total ? "#sin-mapear" : "/equivalencias"} />
        <Stat chico label="Último sondeo" value={s.last_poll_at ? fmtDateTime(s.last_poll_at) : "—"} hint="Última vez que buscó pedidos nuevos" href="/wix#eventos" />
        <Stat
          chico
          label="Última conciliación"
          value={s.last_reconcile_at ? `${fmtDateTime(s.last_reconcile_at)} · ${s.last_reconcile_diffs ?? 0} dif.` : "—"}
          alert={(s.last_reconcile_diffs ?? 0) > 0}
          hint="Compara el stock de Wix con el nuestro"
          href={ultimaDif ? "#conciliacion" : undefined}
        />
      </div>

      {sinMapear.length > 0 && (
        <Card className="mt-4 border-red-200">
          <h2 id="sin-mapear" className="mb-2 scroll-mt-4 font-semibold">SKU que no se encontraron en Wix ({sinMapear.length})</h2>
          <ul className="space-y-1 text-sm">
            {sinMapear.map((x) => (
              <li key={x.id}>
                <Link href={`/equivalencias/${x.id}`} className="font-mono text-rose-deep hover:underline">{x.external_sku}</Link> {x.label}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {ultimaDif && (
        <details id="conciliacion" className="mt-4 scroll-mt-4 rounded-xl border border-line bg-white p-4" open={(s.last_reconcile_diffs ?? 0) > 0}>
          <summary className="cursor-pointer font-semibold">
            Últimas diferencias que encontró la conciliación ({ultimaDif.detail?.diferencias?.length ?? 0} SKU, {fmtDateTime(ultimaDif.at)})
          </summary>
          <p className="my-2 text-xs text-soft">
            Lo que mostraba Wix y lo que correspondía. Se corrigen solas: es normal que aparezcan algunas si se vendió algo justo en ese momento.
          </p>
          <div className="max-h-72 overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>SKU</th>
                  <th className={`${th} text-right`}>Mostraba Wix</th>
                  <th className={`${th} text-right`}>Correspondía</th>
                </tr>
              </thead>
              <tbody>
                {(ultimaDif.detail?.diferencias ?? []).map((d) => (
                  <tr key={d.sku} className="border-b border-blush-100">
                    <td className={`${td} font-mono text-xs`}>{d.sku}</td>
                    <td className={`${td} text-right`}>{d.wix == null ? "—" : fmtQty(d.wix)}</td>
                    <td className={`${td} text-right font-semibold`}>{fmtQty(d.melania)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">Herramientas</h2>
          <div className="flex flex-wrap gap-2">
            <form action={probarConexionWix}><SubmitButton className={btn}>Probar conexión</SubmitButton></form>
            <form action={mapearCatalogoWix}><SubmitButton className={btn}>Mapear catálogo de Wix</SubmitButton></form>
            <form action={sincronizarAhora}><SubmitButton className={btn}>Sincronizar ahora</SubmitButton></form>
            <form action={publicarTodoElStock}><SubmitButton className={btn}>Publicar todo el disponible</SubmitButton></form>
            <form action={conciliarStockWix}><SubmitButton className={btn}>Conciliar stock con Wix</SubmitButton></form>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-soft">
            <li><b>Probar conexión</b>: verifica credenciales y versión de catálogo.</li>
            <li><b>Mapear catálogo</b>: vincula cada SKU de <Link href="/equivalencias" className="text-rose-deep hover:underline">Equivalencias</Link> con su producto/variante en Wix. Hacelo al principio y cada vez que Joel cree productos nuevos.</li>
            <li><b>Sincronizar ahora</b>: procesa pendientes, sondea pedidos nuevos, manda fulfillments y publica stock (lo mismo que hace el cron).</li>
            <li><b>Publicar todo</b>: manda el disponible de Depósito + Store de todos los SKU a Wix.</li>
            <li><b>Conciliar</b>: compara el stock que muestra Wix con el disponible de Melania y corrige las diferencias. Corre solo cada 30 minutos (Wix puede cambiar su cantidad por su cuenta, por ejemplo al reponer stock de un pedido cancelado o si alguien lo edita en el panel).</li>
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Opciones</h2>
          <form action={cambiarOpcionesWix} className="space-y-2 text-sm">
            <label className="flex items-start gap-2">
              <input type="checkbox" name="sync_inventory" value="si" defaultChecked={!!s.sync_inventory} className="mt-1" />
              <span>
                <b>Publicar el disponible a Wix</b>
                <span className="block text-xs text-soft">Stock Melania manda a Wix el disponible de Depósito + Store (físico − reservado por pedidos y para preventa − cuarentena) por cada SKU, así el POS del local tampoco se traba. Packs = disponible ÷ unidades del pack; combos = el componente que menos alcanza.</span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="enable_tracking" value="si" defaultChecked={!!s.enable_tracking} className="mt-1" />
              <span>
                <b>Activar seguimiento de inventario en Wix a los productos que no lo tienen</b>
                <span className="block text-xs text-soft">Hoy {eq.sinSeguimiento} SKU están sin seguimiento (Wix solo muestra "hay / no hay"). Si no se activa, esos no se publican.</span>
              </span>
            </label>
            <SubmitButton className={btn}>Guardar opciones</SubmitButton>
          </form>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-soft">
            <dt>Catálogo Wix</dt><dd>{s.catalog_version ?? "sin mapear"}</dd>
            <dt>Última publicación</dt><dd>{eq.ultimaSync ? fmtDateTime(eq.ultimaSync) : "—"}{eq.conError > 0 && <span className="text-red-700"> · {eq.conError} SKU con error</span>}</dd>
            <dt>Depósito / Store</dt><dd>{s.location_deposito ? "configurados" : <span className="text-red-700">falta configurar</span>}</dd>
          </dl>
        </Card>
      </div>


      <Card className="mt-4">
        <h2 className="mb-1 font-semibold">Cupo web de lanzamiento</h2>
        <p className="mb-3 text-sm text-soft">
          Para lanzamientos con poco stock para la web (ej. la landing de Monodosis 1 y 2): Wix muestra como máximo el cupo y <b>solo en ese SKU</b>, aunque en el Depósito haya más (lo demás queda para la preventa). Los combos, kits y packs que llevan ese producto quedan <b>en 0</b> mientras el cupo esté activo. Cada venta de la web (desde que se creó el cupo) lo va bajando; si se cancela o reembolsa, vuelve.
        </p>
        {cupos.length > 0 && (
          <div className="mb-4 space-y-3">
            {cupos.map((c) => {
              const i = infoCupo.get(c.product_id);
              return (
                <div key={c.product_id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold">{i?.nombre} <span className="font-mono text-xs text-soft">· {c.sku}</span></p>
                    <p className="text-xs text-soft">Desde {fmtDateTime(c.desde)} · {c.actor}</p>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Stat label="Cupo" value={fmtQty(c.cupo)} hint="Lo máximo que se vende por la web" />
                    <Stat label="Vendido por la web" value={fmtQty(c.vendido)} hint="Pedidos web desde que se creó el cupo" />
                    <Stat label="Queda del cupo" value={fmtQty(c.restante)} alert={c.restante === 0} hint="Cupo menos lo vendido" />
                    <Stat label="Wix muestra ahora" value={i?.enWix != null ? fmtQty(i.enWix) : "—"} hint="Última cantidad publicada" />
                  </div>
                  {i && i.otros > 0 && <p className="mt-2 text-xs text-soft">Otros {i.otros} SKU de Wix con este producto (combos, kits, packs) quedan en 0.</p>}
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <form action={guardarCupoWeb} className="flex items-end gap-2">
                      <input type="hidden" name="sku" value={c.sku} />
                      <div>
                        <label className={label}>Cambiar cupo</label>
                        <input name="cupo" type="number" min={0} step={1} defaultValue={c.cupo} className={`${input} w-32`} required />
                      </div>
                      <SubmitButton className={btn}>Guardar</SubmitButton>
                    </form>
                    <form action={quitarCupoWeb}>
                      <input type="hidden" name="producto" value={c.product_id} />
                      <SubmitButton className={`${btn} text-red-700`} confirmar="¿Quitar el cupo? Wix va a mostrar TODO el disponible de este producto, también en combos y kits.">Quitar cupo</SubmitButton>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <form action={guardarCupoWeb} className="flex flex-wrap items-end gap-2">
          <div>
            <label className={label}>SKU de Wix que recibe el stock</label>
            <input name="sku" className={`${input} w-56 font-mono`} placeholder="MEL-MONOD-1-2" required />
          </div>
          <div>
            <label className={label}>Cupo (unidades del producto)</label>
            <input name="cupo" type="number" min={0} step={1} className={`${input} w-32`} placeholder="4000" required />
          </div>
          <SubmitButton className={btn}>Crear cupo</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-soft">Creá el cupo <b>antes</b> de cargar el ingreso. Si ya existe un cupo para ese producto, se actualiza la cantidad (lo vendido se sigue contando desde la misma fecha).</p>
      </Card>

      <Card className="mt-4">
        <h2 id="eventos" className="mb-2 scroll-mt-4 font-semibold">
          {ev ? (ev === "error" ? "Eventos con error" : "Eventos pendientes") : "Últimos eventos"}
          {ev && <Link href="/wix#eventos" className="ml-2 text-sm font-medium text-rose-deep hover:underline">Ver todos</Link>}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Recibido</th>
                <th className={th}>Evento</th>
                <th className={th}>Pedido</th>
                <th className={th}>Origen</th>
                <th className={th}>Estado</th>
                <th className={th}>Resultado</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((e) => (
                <tr key={e.id} className="border-b border-blush-100 align-top">
                  <td className={`${td} whitespace-nowrap text-xs`}>{fmtDateTime(e.received_at)}</td>
                  <td className={`${td} text-xs`}>{e.event_type.replace("wix.ecom.v1.", "")}</td>
                  <td className={`${td} font-mono text-xs`}>{e.entity_id?.slice(0, 8) ?? "—"}</td>
                  <td className={`${td} text-xs`}>{e.source}</td>
                  <td className={`${td} text-xs`}>
                    <span className={e.status === "ERROR" ? "font-medium text-red-700" : e.status === "DONE" ? "text-emerald-800" : "text-amber-800"}>{e.status}</span>
                    {e.attempts > 1 && <span className="text-soft"> ×{e.attempts}</span>}
                  </td>
                  <td className={`${td} max-w-sm text-xs`}>{e.error ? <span className="text-red-700">{e.error}</span> : e.result}</td>
                  <td className={td}>
                    {(e.status === "ERROR" || e.status === "PAUSED" || e.status === "SKIPPED") && (
                      <form action={reintentarEvento}>
                        <input type="hidden" name="id" value={e.id} />
                        <SubmitButton className="text-xs text-rose-deep hover:underline">Reintentar</SubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {eventos.length === 0 && <tr><td className={td} colSpan={7}>Todavía no llegó ningún evento de Wix.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <IrAlDetalle />
    </div>
  );
}
