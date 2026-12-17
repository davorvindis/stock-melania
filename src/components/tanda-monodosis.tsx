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

// tarjeta del Dashboard: cuánto se vendió en preventa de la tanda de 120.000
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <div className="text-xs text-soft">Vendidas o reservadas</div>
          <div className={`font-display text-4xl leading-none ${r.llegoAlTope ? "text-red-700" : "text-ink"}`}>{fmtQty(r.vendidas)}</div>
          <div className="text-xs text-soft">lo que hay que entregar en total</div>
        </div>
        <div>
          <div className="text-xs text-soft">Quedan para vender en preventa</div>
          <div className={`font-display text-4xl leading-none ${r.llegoAlTope ? "text-red-700" : cerca ? "text-amber-700" : "text-ink"}`}>
            {fmtQty(r.restanPreventa)}
          </div>
          <div className="text-xs text-soft">hasta {fmtQty(r.tope)}</div>
        </div>
        <div>
          <div className="text-xs text-soft">Para nuestro stock</div>
          <div className="font-display text-4xl leading-none text-ink">{fmtQty(r.stockPropio)}</div>
          <div className="text-xs text-soft">minorista y mayorista chico</div>
        </div>
        <div>
          <div className="text-xs text-soft">Con sticker, para entregar o vender</div>
          <div className="font-display text-4xl leading-none text-ink">{fmtQty(r.conSticker)}</div>
          <div className="text-xs text-soft">de {fmtQty(r.recibidas)} recibidas de One Pack</div>
        </div>
      </div>
      {/* de dónde están los pares de la orden de compra: se acomoda solo con los movimientos */}
      <ul className="mt-3 space-y-0.5 rounded-lg bg-blush-50 px-3 py-2 text-xs">
        <li>
          🧾 Vendidas o reservadas: <b>{fmtQty(r.vendidas)}</b> = preventas {fmtQty(r.enPreventa)} ({r.preventas}) · web y Store{" "}
          {fmtQty(r.sueltasMinorista)} · mayoristas sin preventa {fmtQty(r.sueltasMayorista)} · pedidos web por armar {fmtQty(r.pedidosWeb)}
        </li>
        <li>
          📦 Recibidas de la orden: <b>{fmtQty(r.recibidas)}</b> de {fmtQty(r.total)}
          {r.faltaRecibir > 0 && <> · faltan recibir <b>{fmtQty(r.faltaRecibir)}</b></>}
        </li>
        <li>
          ✅ Con sticker (entregadas, vendidas o en stock): <b>{fmtQty(r.conSticker)}</b>
        </li>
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
      </ul>
      {/* barra: vendido en preventa, lo que queda hasta el tope y la parte para nuestro stock */}
      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-blush-100">
        <div className={`h-full ${r.llegoAlTope ? "bg-red-500" : "bg-rose-deep"}`} style={{ width: pct(r.vendidas) }} />
        <div className="absolute inset-y-0 border-l-2 border-ink/60" style={{ left: pct(r.tope) }} />
      </div>
      <div className="mt-1 text-xs text-soft">
        La rayita marca el tope ({fmtQty(r.tope)} vendidas o reservadas); de ahí a {fmtQty(r.total)} es nuestro stock.
      </div>
    </Card>
  );
}
