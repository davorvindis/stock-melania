import Link from "next/link";
import { can, requireSection } from "@/lib/auth";
import { campaniasIniciadas, getResumenCampania, veMontosCampania } from "@/lib/black-friday";
import { fmtMoney, fmtQty } from "@/lib/types";
import { Card, PageTitle } from "@/components/ui";
import { Versus } from "@/components/campania";
import { PestaniasVentas } from "../pestanias";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const pesos = (n: number) => fmtMoney(Math.round(n)).replace(/,00$/, "");
const fmtFecha = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}/${d.slice(2, 4)}`;

// Ventas → Eventos especiales: un resumen corto de cada evento (Black Friday, etc.), el más nuevo primero
export default async function EventosPage() {
  const user = await requireSection("ventas");
  const montos = veMontosCampania(user);
  const eventos = campaniasIniciadas();
  const resumenes = await Promise.all(eventos.map((c) => getResumenCampania(c).catch(() => null)));

  return (
    <div>
      <PestaniasVentas activa="/ventas/eventos" forecast={can(user, "forecast")} />
      <PageTitle>Eventos especiales</PageTitle>
      <p className="mb-4 text-sm text-soft">
        Cómo se vendió en cada fecha especial (Black Friday, etc.) contra lo normal: el promedio de los mismos días de las semanas anteriores. Tocá uno para ver el
        resumen completo y descargarlo en PDF.
      </p>
      {eventos.length === 0 && <Card>Todavía no hubo ningún evento especial.</Card>}
      <div className="grid gap-3 md:grid-cols-2">
        {eventos.map((c, i) => {
          const r = resumenes[i];
          return (
            <Link key={c.slug} href={`/ventas/eventos/${c.slug}`} className="block rounded-xl border border-line bg-white p-4 hover:border-rose-deep/60">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{c.nombre}</h2>
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${r?.estado === "EN_CURSO" ? "bg-rose-deep text-white" : "bg-blush-100 text-soft"}`}
                >
                  {r?.estado === "EN_CURSO" ? "en curso" : "terminado"}
                </span>
              </div>
              <div className="text-sm text-soft">
                Del {fmtFecha(c.desde)} al {fmtFecha(c.hasta)}
              </div>
              {r ? (
                <>
                  <div className="mt-3 text-xs text-soft">Minorista (web + Store)</div>
                  <div className="mt-1 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="font-display text-2xl leading-none">{fmtQty(r.minorista.pedidos)}</span> pedidos
                      <Versus actual={r.minorista.pedidos} base={r.baseMinorista.pedidos} />
                    </div>
                    <div>
                      <span className="font-display text-2xl leading-none">{fmtQty(r.minorista.unidades)}</span> u.
                      <Versus actual={r.minorista.unidades} base={r.baseMinorista.unidades} />
                    </div>
                    {montos && (
                      <div className="col-span-2">
                        <span className="font-medium">{pesos(r.minorista.monto)}</span> facturado
                        <Versus actual={r.minorista.monto} base={r.baseMinorista.monto} />
                      </div>
                    )}
                  </div>
                  <div className="mt-2 text-sm text-soft">
                    {r.promo.length} producto(s) en promo · {fmtQty(r.promoTotales.unidades)} u. vendidas con descuento
                  </div>
                </>
              ) : (
                <div className="mt-3 text-sm text-soft">No se pudo calcular el resumen ahora. Probá de nuevo en un rato.</div>
              )}
              <div className="mt-3 text-sm font-medium text-rose-deep">Ver resumen completo →</div>
            </Link>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-soft">Para sumar una fecha nueva (Cyber Monday, Día de la Madre...) avisale a Joel antes de que empiece, así queda medida desde el primer día.</p>
    </div>
  );
}
