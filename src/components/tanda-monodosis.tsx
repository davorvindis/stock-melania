import Link from "next/link";
import { Card } from "@/components/ui";
import { fmtQty } from "@/lib/types";
import { TANDA_MONODOSIS, type ResumenTanda } from "@/lib/tanda-monodosis";

// cartel rojo cuando la preventa llegó al tope (Dashboard y Preventa)
export function AvisoTopeMonodosis({ r }: { r: ResumenTanda }) {
  if (!r.llegoAlTope) return null;
  return (
    <div role="alert" className="mb-3 rounded-lg border-2 border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-900">
      <b>
        ⛔ Llegaste a las {fmtQty(r.tope)} {TANDA_MONODOSIS.nombre} vendidas: no realices más preventas.
      </b>{" "}
      Las {fmtQty(r.stockPropio)} que quedan de la tanda son para venta minorista y mayorista chica hasta que llegue la próxima.
    </div>
  );
}

function Dato({ titulo, valor, detalle, color = "text-ink" }: { titulo: string; valor: number; detalle: React.ReactNode; color?: string }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="text-xs font-medium text-soft">{titulo}</div>
      <div className={`font-display text-4xl leading-none ${color}`}>{fmtQty(valor)}</div>
      <div className="mt-1 text-xs text-soft">{detalle}</div>
    </div>
  );
}

// tortita de avance de entregas: de lo vendido, cuánto ya se entregó y cuánto falta
function TortaEntregas({ r }: { r: ResumenTanda }) {
  const base = r.entregadas + r.pendienteEntrega;
  if (base <= 0) return null;
  const pEnt = (r.entregadas / base) * 100;
  const fmtPct = (n: number) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
  const basePrev = r.preventaEntregada + r.preventaPendiente;
  const radio = 15.9155; // circunferencia = 100: el dash es directamente el porcentaje
  return (
    <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-line p-3">
      <svg viewBox="0 0 36 36" className="h-28 w-28 shrink-0" role="img" aria-label={`${fmtPct(pEnt)} entregadas`}>
        <circle cx="18" cy="18" r={radio} fill="none" strokeWidth="4.5" className="stroke-red-500" />
        <circle
          cx="18"
          cy="18"
          r={radio}
          fill="none"
          strokeWidth="4.5"
          strokeDasharray={`${pEnt} ${100 - pEnt}`}
          transform="rotate(-90 18 18)"
          className="stroke-emerald-300"
        />
        <text x="18" y="18" textAnchor="middle" dominantBaseline="central" className="fill-ink text-[7px] font-semibold">
          {Math.round(pEnt)}%
        </text>
      </svg>
      <div className="space-y-1 text-sm">
        <div className="text-xs font-medium text-soft">Avance de entregas (sobre {fmtQty(base)} vendidas)</div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-emerald-300" />
          Ya entregadas: <b>{fmtPct(pEnt)}</b> ({fmtQty(r.entregadas)})
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-red-500" />
          Pendientes de entrega: <b>{fmtPct(100 - pEnt)}</b> ({fmtQty(r.pendienteEntrega)})
        </div>
        {basePrev > 0 && (
          <div className="text-xs text-soft">
            Solo preventas: {fmtPct((r.preventaEntregada / basePrev) * 100)} entregado ({fmtQty(r.preventaEntregada)} de {fmtQty(basePrev)})
          </div>
        )}
      </div>
    </div>
  );
}

// tarjeta del Dashboard: la tanda de 120.000 pares separada por estado
export function TarjetaTandaMonodosis({ r }: { r: ResumenTanda }) {
  const pct = (n: number) => `${Math.min(100, (n / r.total) * 100)}%`;
  const cerca = !r.llegoAlTope && r.restanPreventa <= 2_000;
  return (
    <Card className={`mt-4 ${r.llegoAlTope ? "border-red-300" : cerca ? "border-amber-300" : ""}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {TANDA_MONODOSIS.nombre}: tanda de {fmtQty(r.total)} pares
        </h2>
        <Link href="/preventa" className="text-sm font-medium text-rose-deep hover:underline">
          Ver preventas →
        </Link>
      </div>
      <AvisoTopeMonodosis r={r} />

      {/* vendido de la tanda contra el tope */}
      <p className="text-sm">
        Vendidas en total: <b className={r.llegoAlTope ? "text-red-700" : ""}>{fmtQty(r.vendidas)}</b> · quedan{" "}
        <b className={r.llegoAlTope ? "text-red-700" : cerca ? "text-amber-700" : ""}>{fmtQty(r.restanPreventa)}</b> para vender en
        preventa (tope {fmtQty(r.tope)}) · {fmtQty(r.stockPropio)} para nuestro stock
      </p>
      <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-blush-100">
        <div className={`h-full ${r.llegoAlTope ? "bg-red-500" : "bg-rose-deep"}`} style={{ width: pct(r.vendidas) }} />
        <div className="absolute inset-y-0 border-l-2 border-ink/60" style={{ left: pct(r.tope) }} />
      </div>
      <div className="mt-1 text-xs text-soft">
        La rayita marca el tope de {fmtQty(r.tope)}; de ahí a {fmtQty(r.total)} es nuestro stock.
      </div>

      {/* por estado */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Dato
          titulo="Vendidas, pendientes de entrega"
          valor={r.pendienteEntrega}
          detalle={
            <>
              {fmtQty(r.preventaPendiente)} de preventas · {fmtQty(r.pedidosWeb)} de pedidos web sin armar
            </>
          }
        />
        <Dato
          titulo="Ya entregadas (salieron del stock)"
          valor={r.entregadas}
          detalle={
            <>
              {fmtQty(r.preventaEntregada)} de preventas · {fmtQty(r.sueltasMinorista)} web y Store · {fmtQty(r.sueltasMayorista)} mayoristas sin
              preventa
            </>
          }
        />
        <Dato
          titulo="Stock disponible con sticker"
          valor={r.stockConSticker}
          color="text-emerald-800"
          detalle={
            <>
              {fmtQty(r.apartadoPreventa)} apartadas para preventa · {fmtQty(r.pedidosWeb)} para pedidos web ·{" "}
              <b className="text-emerald-800">{fmtQty(r.libre)} libres para vender</b>
            </>
          }
        />
      </div>

      <TortaEntregas r={r} />

      {/* lo que no se puede usar todavía y lo que falta de la orden */}
      <ul className="mt-3 space-y-0.5 rounded-lg bg-blush-50 px-3 py-2 text-xs">
        {r.sinSticker > 0 && (
          <li className="text-red-800">
            ⛔ Sin sticker en cuarentena: <b>{fmtQty(r.sinSticker)}</b> (no se pueden entregar ni vender)
          </li>
        )}
        {r.enLaboratorio > 0 && (
          <li className="text-amber-800">
            🏷️ En One Pack pegando el sticker: <b>{fmtQty(r.enLaboratorio)}</b>
          </li>
        )}
        <li>
          📦 Recibidas de la orden de One Pack: <b>{fmtQty(r.recibidas)}</b> de {fmtQty(r.total)}
          {r.faltaRecibir > 0 && <> · faltan recibir <b>{fmtQty(r.faltaRecibir)}</b></>} · con sticker {fmtQty(r.conSticker)}
        </li>
        {r.ajusteRecuento < 0 && (
          <li className="text-red-800">
            ⚠ Faltante por recuento físico: <b>{fmtQty(-r.ajusteRecuento)}</b> (ajustado en Stock; ver motivo en Movimientos)
          </li>
        )}
        {r.ajusteRecuento > 0 && <li>Sobrante por recuento físico: {fmtQty(r.ajusteRecuento)}</li>}
        {r.otrasSalidas > 0 && <li>Roturas, uso interno y kits armados: {fmtQty(r.otrasSalidas)}</li>}
      </ul>
    </Card>
  );
}
