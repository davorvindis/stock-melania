import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, can, vePreventa } from "@/lib/auth";
import { agruparPedidos, diasRecientes, getVentas, rangoMesActual } from "@/lib/ventas";
import { contarPendientesVacaciones } from "@/lib/personal";
import { getPendientes } from "@/lib/preventa";
import { cierresSinVer } from "@/lib/caja";
import { contarPendientesCF } from "@/lib/caja-fuerte";
import { confirmacionesDeHoy } from "@/lib/avisos-demorados";
import { getAvisosWix } from "@/lib/wix/queries";
import { getSaludWix } from "@/lib/wix/salud";
import { FranjaSaludWix } from "@/components/salud-wix";
import { getPedidosListos } from "@/lib/pedidos-listos";
import { getFeriados } from "@/lib/feriados";
import { demorado } from "@/components/pedido-badge";
import { TarjetaPedidosEnEspera, TarjetaPedidosListos } from "@/components/pedidos-listos";
import { getPedidosEnEspera } from "@/lib/pedidos-espera";
import { getBalances, getMovements, getCounts, getSeparables, getResumenStock, isAvailable, enCajaCerrada } from "@/lib/queries";
import { MOVEMENT_LABELS, fmtQty, fmtDateTime } from "@/lib/types";
import { Card, PageTitle, Stat, th, td } from "@/components/ui";
import { MovementCard, OrigenDestino } from "@/components/movement-card";
import { HBarChart, DailyFlowChart } from "@/components/charts";
import { campaniaEnDashboard, getResumenCampania, veMontosCampania } from "@/lib/black-friday";
import { TarjetaCampania } from "@/components/campania";
import { getResumenTanda, veAvanceEntregas, veTandaMonodosis } from "@/lib/tanda-monodosis";
import { AvanceEntregasMonodosis, TarjetaTandaMonodosis } from "@/components/tanda-monodosis";

export const dynamic = "force-dynamic";

const TIPOS_PRODUCTO: [string, string][] = [
  ["", "Todos"],
  ["TERMINADO", "Terminado"],
  ["MONODOSIS", "Monodosis"],
  ["KIT", "Kits"],
  ["PACKAGING", "Packaging"],
  ["ACCESORIO", "Accesorios"],
  ["GRANEL", "Granel"],
];

const diaClave = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const user = await requireUser();
  const { tipo } = await searchParams;
  const tipoSel = TIPOS_PRODUCTO.some(([v]) => v === tipo) ? tipo! : "";
  // ventas: el reporte completo para quien tiene la pestaña Ventas; el resto ve las suyas
  const verTodas = can(user, "ventas");
  const mes = rangoMesActual();
  const ultimos14 = diasRecientes(14);
  const hace14 = ultimos14[0].clave;
  const desdeVentas = hace14 < mes.desde ? hace14 : mes.desde;
  const apruebaVacaciones = user.role === "ADMIN" && can(user, "vacaciones");
  const verPreventas = vePreventa(user);
  // aviso de cierre de caja: solo administradores con la pestaña (Joel y Mel)
  const veCierres = user.role === "ADMIN" && can(user, "caja");
  const vePedidos = can(user, "pedidos");
  const veStock = can(user, "stock");
  // salud de la conexión con Wix: Joel, Mel y Yura (admin / encargada)
  const veSaludWix = user.role === "ADMIN" || user.role === "MANAGER" || user.role === "VIEWER";
  // campaña de descuentos en curso (Black Friday): la ve quien tiene Ventas
  const campania = verTodas ? campaniaEnDashboard() : null;
  const [balances, movements, counts, ventas, vacPendientes, preventaPend, cierresNuevos, cfPendientes, wix, separables, listos, feriados, saludWix, resumen, enEspera, conMinimo, resumenCampania, tanda] = await Promise.all([
    getBalances(),
    getMovements(8),
    getCounts(),
    getVentas({ desde: desdeVentas, hasta: mes.hasta, persona: verTodas ? undefined : user.alias }),
    apruebaVacaciones ? contarPendientesVacaciones() : Promise.resolve(0),
    verPreventas ? getPendientes() : Promise.resolve([]),
    veCierres ? cierresSinVer(user.id) : Promise.resolve([]),
    veCierres ? contarPendientesCF() : Promise.resolve(0),
    vePedidos ? getAvisosWix() : Promise.resolve(null),
    getSeparables(),
    vePedidos ? getPedidosListos() : Promise.resolve(null),
    vePedidos ? getFeriados() : Promise.resolve(new Set<string>()),
    veSaludWix ? getSaludWix().catch(() => null) : Promise.resolve(null),
    getResumenStock(),
    vePedidos ? getPedidosEnEspera() : Promise.resolve([]),
    // productos con stock mínimo: los que no tienen nada no aparecen en los saldos
    db().from("products").select("id, sku, name, type, min_stock").eq("active", true).gt("min_stock", 0).then((r) => r.data ?? []),
    campania ? getResumenCampania(campania).catch(() => null) : Promise.resolve(null),
    // tanda de Monodosis 1 y 2: Joel, Mel y Yura (completa); Juan y Francisco (solo avance de entregas)
    veAvanceEntregas(user) ? getResumenTanda().catch(() => null) : Promise.resolve(null),
  ]);
  // pagados hace más de 3 días hábiles sin procesar (la consulta trae los de más de 3 días corridos)
  const demorados = wix ? wix.demorados.filter((p) => demorado(p, feriados)) : [];
  // quién del Depósito ya vio hoy el cartel de cada demorado (para Joel y Mel)
  const vistosDemorados = user.role === "ADMIN" ? await confirmacionesDeHoy(demorados.map((p) => p.id)).catch(() => new Map<string, string[]>()) : null;
  const conteosARevisar = counts.filter((c) => c.status === "CLOSED");
  const conteosARecontar = can(user, "conteos") ? counts.filter((c) => c.status === "RECOUNT") : [];

  const fisico = balances.reduce((s, b) => s + Number(b.quantity), 0);
  const enCuarentena = balances
    .filter((b) => b.location.is_quarantine || (b.lot && b.lot.status !== "ACTIVE"))
    .reduce((s, b) => s + Number(b.quantity), 0);

  // bajo mínimo: suma disponible por producto vs stock mínimo, solo Depósito + Store
  // (lo que está en laboratorios no se puede vender todavía)
  const ventaLocs = new Set(resumen.ubicacionesVenta);
  const porProducto = new Map<string, { sku: string; name: string; type: string; min: number; qty: number }>();
  for (const b of balances) {
    const cur = porProducto.get(b.product.id) ?? {
      sku: b.product.sku,
      name: b.product.name,
      type: b.product.type,
      min: Number(b.product.min_stock),
      qty: 0,
    };
    // la caja cerrada también cuenta: el producto está, solo falta abrirla
    if (ventaLocs.has(b.location.id) && (isAvailable(b) || enCajaCerrada(b))) cur.qty += Number(b.quantity);
    porProducto.set(b.product.id, cur);
  }
  // los que se quedaron sin nada (sin saldo) también cuentan
  for (const p of conMinimo) {
    if (!porProducto.has(p.id)) porProducto.set(p.id, { sku: p.sku, name: p.name, type: p.type, min: Number(p.min_stock), qty: 0 });
  }
  // primero los que están en 0, después los más lejos del mínimo
  const bajoMinimo = [...porProducto.values()]
    .filter((p) => p.min > 0 && p.qty < p.min)
    .sort((a, b) => a.qty / a.min - b.qty / b.min);
  // blisters/packs sin separar de los que están bajo mínimo (ej. Monodosis Botox x1)
  const sinSeparar = (sku: string) => {
    const id = [...porProducto.entries()].find(([, v]) => v.sku === sku)?.[0];
    return separables
      .filter((x) => x.destino === id)
      .map((x) => ({ ...x, qty: porProducto.get(x.id)?.qty ?? 0 }))
      .filter((x) => x.qty > 0);
  };

  // disponible por tipo de producto (para los filtros del gráfico)
  const totalPorTipo = new Map<string, { qty: number; productos: number }>();
  for (const p of porProducto.values()) {
    if (p.qty <= 0) continue;
    const t = totalPorTipo.get(p.type) ?? { qty: 0, productos: 0 };
    t.qty += p.qty;
    t.productos += 1;
    totalPorTipo.set(p.type, t);
  }
  const delTipo = [...porProducto.values()]
    .filter((p) => p.qty > 0 && (!tipoSel || p.type === tipoSel))
    .sort((a, b) => b.qty - a.qty);
  const totalTipo = delTipo.reduce((s, p) => s + p.qty, 0);

  // ventas: últimos 14 días por día + resumen del mes
  const dias = new Map(ultimos14.map((d) => [d.clave, { label: d.label, inQty: 0, outQty: 0 }]));
  for (const v of ventas) {
    const b = dias.get(diaClave.format(new Date(v.occurred_at)));
    if (!b) continue;
    if (v.type === "SALE") b.inQty += Number(v.quantity);
    if (v.type === "WHOLESALE_SALE") b.outQty += Number(v.quantity);
  }
  const delMes = ventas.filter((v) => diaClave.format(new Date(v.occurred_at)) >= mes.desde);
  const pedidosMes = agruparPedidos(delMes);
  const resumenMes = (t: string) => ({
    u: delMes.filter((v) => v.type === t).reduce((s, v) => s + Number(v.quantity), 0),
    p: pedidosMes.filter((x) => x.tipo === t).length,
  });
  const vMin = resumenMes("SALE");
  const vMay = resumenMes("WHOLESALE_SALE");

  // lotes próximos a vencer (90 días)
  const limite = new Date();
  limite.setDate(limite.getDate() + 90);
  const porVencer = balances.filter(
    (b) => b.lot?.expires_on && new Date(b.lot.expires_on) <= limite
  );

  return (
    <div>
      <PageTitle>Dashboard</PageTitle>
      {saludWix && <FranjaSaludWix s={saludWix} conLink={user.role === "ADMIN" && can(user, "wix")} />}

      {cfPendientes > 0 && (
        <Card className="mb-4 border-amber-300 bg-amber-50">
          <p className="text-sm">
            🔐 <b>Caja fuerte: {cfPendientes} movimiento(s) para aprobar.</b>{" "}
            <Link href="/caja/fuerte" className="font-semibold text-rose-deep hover:underline">
              Revisar →
            </Link>
          </p>
        </Card>
      )}

      {cierresNuevos.length > 0 && (
        <Card className="mb-4 border-rose-deep/40 bg-blush-100">
          <p className="text-sm">
            📋 <b>{cierresNuevos[0].submitted_by ?? "Yura"} envió el cierre de caja</b>{" "}
            {cierresNuevos.map((c, i) => (
              <span key={c.id}>
                {i > 0 && " · "}
                <Link href={`/caja/${c.closing_date}`} className="font-semibold text-rose-deep hover:underline">
                  Ver cierre del {c.closing_date.split("-").reverse().join("/")}
                </Link>
              </span>
            ))}
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Unidades físicas" value={fmtQty(fisico)} hint="Todo lo de Melania, esté donde esté" href={veStock ? "/stock" : undefined} />
        <Stat
          label="Disponibles para venta"
          value={fmtQty(resumen.disponibleVenta)}
          href={veStock ? "/stock?ubicacion=venta&disp=si" : undefined}
          hint={`Depósito + Store${resumen.reservado > 0 ? `, sin ${fmtQty(resumen.reservado)} reservadas para pedidos` : ""}${resumen.reservadoPreventa > 0 ? `${resumen.reservado > 0 ? " ni" : ", sin"} ${fmtQty(resumen.reservadoPreventa)} reservadas para preventa` : ""}`}
        />
        <Stat
          label="En laboratorios"
          value={fmtQty(resumen.enLaboratorios)}
          hint="De Melania, en proveedores"
          href={veStock ? "/stock?ubicacion=labs&vista=lote" : undefined}
        />
        <Stat label="En cuarentena / bloqueado" value={fmtQty(enCuarentena)} alert={enCuarentena > 0} href={veStock ? "/stock?disp=bloq&vista=lote" : undefined} />
        <Stat label="Productos bajo mínimo" value={bajoMinimo.length} alert={bajoMinimo.length > 0} href={bajoMinimo.length > 0 ? "#bajo-minimo" : undefined} />
      </div>

      {tanda && (veTandaMonodosis(user) ? <TarjetaTandaMonodosis r={tanda} veStock={veStock} /> : <AvanceEntregasMonodosis r={tanda} />)}

      {resumenCampania && <TarjetaCampania r={resumenCampania} montos={veMontosCampania(user)} />}

      {(() => {
        // preventas pendientes de productos que ya tienen stock disponible (sin contar los laboratorios)
        const conStock = new Set(balances.filter((b) => isAvailable(b) && !b.location.supplier_id && Number(b.quantity) > 0).map((b) => b.product.id));
        const listas = preventaPend.filter((l) => conStock.has(l.product_id));
        const clientes = new Set(listas.map((l) => l.preorder.id)).size;
        return listas.length > 0 ? (
          <Card className="mt-4 border-emerald-200">
            <p className="text-sm">
              <b className="text-emerald-800">Hay stock para {clientes} preventa(s) pendiente(s).</b>{" "}
              <Link href="/preventa" className="font-medium text-rose-deep hover:underline">
                {can(user, "preventa") ? "Entregar →" : "Ver →"}
              </Link>
            </p>
          </Card>
        ) : null;
      })()}

      {wix && wix.configurado && !wix.enabled && (
        <Card className="mt-4 border-red-200">
          <p className="text-sm">
            <b className="text-red-800">Integración con Wix desconectada.</b> Las ventas del local se cargan a mano.{" "}
            {user.role === "ADMIN" && <Link href="/wix" className="font-medium text-rose-deep hover:underline">Ver →</Link>}
          </p>
        </Card>
      )}
      {demorados.length > 0 && (
        <Card className="mt-4 border-red-200">
          <p className="text-sm">
            <b className="text-red-800">{demorados.length} pedido(s) web pagados hace más de 3 días hábiles sin procesar:</b>{" "}
            {demorados.slice(0, 6).map((p) => `#${p.number ?? "?"}`).join(", ")}
            {demorados.length > 6 && "…"}{" "}
            <Link href="/pedidos" className="font-medium text-rose-deep hover:underline">Armar →</Link>
          </p>
          {vistosDemorados && (
            <ul className="mt-1 space-y-0.5 text-xs text-soft">
              {demorados.slice(0, 6).map((p) => {
                const vistos = vistosDemorados.get(p.id) ?? [];
                return (
                  <li key={p.id}>
                    #{p.number ?? "?"}: {vistos.length ? `el cartel de aviso lo vieron hoy ${vistos.join(", ")}` : "nadie del Depósito vio hoy el cartel de aviso todavía"}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
      {listos && (
        <div className="mt-4">
          <TarjetaPedidosListos r={listos} />
        </div>
      )}
      {enEspera.length > 0 && (
        <div className="mt-4">
          <TarjetaPedidosEnEspera pedidos={enEspera} />
        </div>
      )}
      {wix && wix.revisar.length > 0 && (
        <Card className="mt-4 border-amber-200">
          <p className="text-sm">
            <b className="text-amber-800">{wix.revisar.length} pedido(s) de Wix a revisar</b> (sin equivalencia, falta stock, reembolso o marcado en Wix).{" "}
            <Link href="/pedidos?estado=todos&revisar=si" className="font-medium text-rose-deep hover:underline">Revisar →</Link>
          </p>
        </Card>
      )}
      {vacPendientes > 0 && (
        <Card className="mt-4 border-amber-200">
          <p className="text-sm">
            <b className="text-amber-800">
              {vacPendientes} solicitud(es) de vacaciones para aprobar.
            </b>{" "}
            <Link href="/vacaciones" className="font-medium text-rose-deep hover:underline">
              Revisar →
            </Link>
          </p>
        </Card>
      )}

      {conteosARecontar.length > 0 && (
        <Card className="mt-4 border-amber-200">
          <h2 className="mb-1 font-semibold text-amber-800">Hay productos para recontar</h2>
          <p className="text-sm">
            {conteosARecontar.map((c) => (
              <Link key={c.id} href={`/conteos/${c.id}`} className="mr-3 font-medium text-rose-deep hover:underline">
                Conteo {c.location.name} del {new Date(c.opened_at).toLocaleDateString("es-AR")} →
              </Link>
            ))}
          </p>
        </Card>
      )}

      {conteosARevisar.length > 0 && (
        <Card className="mt-4 border-amber-200">
          <h2 className="mb-1 font-semibold text-amber-800">
            {conteosARevisar.length} conteo(s) esperando revisión
          </h2>
          <p className="text-sm">
            Hay diferencias de conteo sin aprobar ni rechazar.{" "}
            <Link href="/conteos" className="font-medium text-rose-deep hover:underline">
              Ir a conteos →
            </Link>
          </p>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Disponible por producto</h2>
            <span className="text-sm text-soft">
              {fmtQty(totalTipo)} u. en {delTipo.length} producto(s)
            </span>
          </div>
          <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">
            {TIPOS_PRODUCTO.filter(([v]) => !v || totalPorTipo.has(v)).map(([v, l]) => (
              <Link
                key={v || "todos"}
                href={v ? `/?tipo=${v}` : "/"}
                scroll={false}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                  tipoSel === v ? "border-rose-deep bg-rose-deep text-white" : "border-line bg-white text-soft hover:border-blush"
                }`}
              >
                {l}
                {v && <span className="ml-1 opacity-75">{fmtQty(totalPorTipo.get(v)!.qty)}</span>}
              </Link>
            ))}
          </div>
          <HBarChart items={delTipo.slice(0, 10).map((p) => ({ label: p.name, value: p.qty }))} />
          {delTipo.length > 10 && (
            <Link href="/stock" className="mt-3 inline-block text-sm text-rose-deep hover:underline">
              y {delTipo.length - 10} producto(s) más: ver en Stock →
            </Link>
          )}
        </Card>
        <Card className="min-w-0">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">{verTodas ? "Ventas" : "Mis ventas"} — últimos 14 días</h2>
            {verTodas && (
              <Link href="/ventas" className="text-sm text-rose-deep hover:underline">
                Ver reporte →
              </Link>
            )}
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
            <a href={verTodas ? "/ventas?canal=minorista&vista=pedidos#detalle" : undefined} className={`block rounded-lg bg-blush-50 px-3 py-2 ${verTodas ? "hover:bg-blush-100" : ""}`}>
              <div className="text-xs text-soft">Minorista este mes</div>
              <div className="font-display text-2xl leading-none">{fmtQty(vMin.u)} u.</div>
              <div className="text-xs text-soft">{vMin.p} pedido(s)</div>
              {verTodas && <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>}
            </a>
            <a href={verTodas ? "/ventas?canal=mayorista&vista=pedidos#detalle" : undefined} className={`block rounded-lg bg-blush-50 px-3 py-2 ${verTodas ? "hover:bg-blush-100" : ""}`}>
              <div className="text-xs text-soft">Mayorista este mes</div>
              <div className="font-display text-2xl leading-none">{fmtQty(vMay.u)} u.</div>
              <div className="text-xs text-soft">{vMay.p} pedido(s)</div>
              {verTodas && <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>}
            </a>
          </div>
          <DailyFlowChart
            days={[...dias.values()]}
            leyenda={["Minorista", "Mayorista"]}
            vacio="Sin ventas en los últimos 14 días."
          />
        </Card>
      </div>

      {bajoMinimo.length > 0 && (
        <Card className="mt-4 scroll-mt-4 border-red-200">
          <h2 id="bajo-minimo" className="mb-2 font-semibold text-red-800">⚠ Bajo stock mínimo</h2>
          <ul className="space-y-1 text-sm">
            {bajoMinimo.map((p) => (
              <li key={p.sku}>
                {p.qty <= 0 && <span className="mr-1.5 rounded-full bg-red-700 px-2 py-0.5 text-xs font-semibold text-white">SIN STOCK</span>}
                <span className="font-medium">{p.name}</span> ({p.sku}): disponible{" "}
                <span className="font-semibold text-red-700">{fmtQty(p.qty)}</span> / mínimo {fmtQty(p.min)}
                {sinSeparar(p.sku).map((x) => (
                  <span key={x.id} className="text-emerald-800">
                    {" "}(+ {fmtQty(x.qty)} {x.label} sin separar: separá desde Stock)
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {porVencer.length > 0 && (
        <Card className="mt-4 border-amber-200">
          <h2 className="mb-2 font-semibold text-amber-800">Lotes que vencen en los próximos 90 días</h2>
          <ul className="space-y-1 text-sm">
            {porVencer.map((b) => (
              <li key={b.id}>
                {b.product.name} — lote {b.lot!.code} en {b.location.name}: {fmtQty(b.quantity)} u., vence{" "}
                {new Date(b.lot!.expires_on!).toLocaleDateString("es-AR")}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Últimos movimientos</h2>
          <Link href="/movimientos" className="text-sm text-rose-deep hover:underline">
            Ver todos →
          </Link>
        </div>
        <div className="space-y-2 sm:hidden">
          {movements.map((m) => (
            <MovementCard key={m.id} movement={m} />
          ))}
        </div>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Fecha</th>
                <th className={th}>Tipo</th>
                <th className={th}>Producto</th>
                <th className={th}>Cant.</th>
                <th className={th}>Origen → Destino</th>
                <th className={th}>Quién</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-b border-blush-100">
                  <td className={td}>{fmtDateTime(m.occurred_at)}</td>
                  <td className={td}>{MOVEMENT_LABELS[m.type] ?? m.type}</td>
                  <td className={td}>
                    {m.product.name}
                    {m.lot ? <span className="text-soft"> · {m.lot.code}</span> : null}
                  </td>
                  <td className={`${td} font-medium`}>{fmtQty(m.quantity)}</td>
                  <td className={td}>
                    <OrigenDestino m={m} />
                  </td>
                  <td className={td}>{m.actor ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
