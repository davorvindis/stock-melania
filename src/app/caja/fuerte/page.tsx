import Link from "next/link";
import { can, requireSection } from "@/lib/auth";
import { esTraspaso, getCajaFuerte, sumaAlSaldo, type MovimientoCF } from "@/lib/caja-fuerte";
import { revisarMovimientoCF, traspasarCajaChica } from "@/lib/caja-fuerte-actions";
import { hoyAR } from "@/lib/backup";
import { dolares, pesos } from "@/lib/caja-calc";
import { fmtDateTime } from "@/lib/types";
import { IrAlDetalle } from "@/components/ir-al-detalle";
import { Card, Flash, PageTitle } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { FormCajaFuerte } from "@/components/form-caja-fuerte";

export const dynamic = "force-dynamic";

const dmy = (f: string) => f.split("-").reverse().join("/");
const plata = (v: number, m: "ARS" | "USD") => (m === "USD" ? dolares(v) : pesos(v));
const ESTADO: Record<MovimientoCF["status"], string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  APROBADO: "bg-emerald-100 text-emerald-800",
  RECHAZADO: "bg-stone-200 text-stone-700",
};
const titulo = (m: MovimientoCF) =>
  m.kind === "RETIRO"
    ? `Retiro ${m.scope === "TOTAL" ? "total" : "parcial"}`
    : m.kind === "A_CAJA_CHICA"
      ? "Pasó a caja chica"
      : m.kind === "DE_CAJA_CHICA"
        ? "Volvió de caja chica"
        : "Ingreso manual";
const quien = (m: MovimientoCF) =>
  !m.person || esTraspaso(m.kind) ? "" : ` · ${m.kind === "RETIRO" ? "retiró" : "trajo"} ${m.person}`;
const campo =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base focus:border-blush focus:outline-none focus:ring-2 focus:ring-blush-100";

export default async function CajaFuertePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; moneda?: string }> }) {
  const user = await requireSection("caja");
  const sp = await searchParams;
  const aprueba = user.role === "ADMIN" && can(user, "caja");
  const cf = await getCajaFuerte();
  const moneda = sp.moneda === "ARS" || sp.moneda === "USD" ? sp.moneda : null;
  const historial = [
    ...cf.movimientos.map((m) => ({ fecha: m.movement_date, m })),
    ...cf.entradas.map((e) => ({ fecha: e.fecha, e })),
  ]
    .filter((h) => !moneda || ("m" in h && h.m ? h.m.currency === moneda : "e" in h && h.e ? !!(moneda === "ARS" ? h.e.ars : h.e.usd) : false))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <div className="max-w-4xl">
      <Link href="/caja" className="text-sm text-rose-deep hover:underline">
        ← Cierre de caja
      </Link>
      <PageTitle>Caja fuerte</PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <p className="mb-4 text-sm text-soft">
        Solo efectivo, en pesos y en dólares. Suma lo que en los cierres enviados figura con &quot;¿Dónde ingresó el dinero?&quot; = Caja
        fuerte, y los ingresos manuales; resta los retiros. Los retiros e ingresos que carga Yura cuentan recién cuando los aprueban Joel o Mel; los que cargan Joel o Mel quedan aprobados al instante. Los
        pases a caja chica (y lo que vuelve de ella) cuentan al instante y quedan con el usuario de quien lo hizo.
      </p>

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Link href="/caja/fuerte?moneda=ARS#historial" className="block rounded-xl border border-rose-deep/30 bg-blush-100 p-3 hover:border-rose-deep">
          <div className="text-xs text-soft">Pendiente de retirar (pesos)</div>
          <div className="mt-1 font-display text-2xl">{pesos(cf.porRetirar.ARS)}</div>
          <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>
        </Link>
        <Link href="/caja/fuerte?moneda=USD#historial" className="block rounded-xl border border-rose-deep/30 bg-blush-100 p-3 hover:border-rose-deep">
          <div className="text-xs text-soft">Pendiente de retirar (USD)</div>
          <div className="mt-1 font-display text-2xl">{dolares(cf.porRetirar.USD)}</div>
          <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>
        </Link>
        <Link href="/caja/fuerte#historial" className="block rounded-xl border border-blush-100 bg-white p-3 hover:border-blush">
          <div className="text-xs text-soft">Saldo en caja fuerte</div>
          <div className="mt-1 font-semibold">{pesos(cf.saldo.ARS)}</div>
          <div className="text-sm">{dolares(cf.saldo.USD)}</div>
          <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>
        </Link>
        <a
          href={cf.pendientesAprobar.length ? "#aprobar" : undefined}
          className={`block rounded-xl border p-3 ${cf.pendientesAprobar.length ? "border-amber-300 bg-amber-50" : "border-blush-100 bg-white"}`}
        >
          <div className="text-xs text-soft">Esperando aprobación</div>
          <div className="mt-1 font-semibold">{cf.pendientesAprobar.length} movimiento(s)</div>
          {(cf.pendiente.ARS > 0 || cf.pendiente.USD > 0) && (
            <div className="text-xs text-amber-800">
              Retiros: {pesos(cf.pendiente.ARS)}
              {cf.pendiente.USD ? ` · ${dolares(cf.pendiente.USD)}` : ""}
            </div>
          )}
          {cf.pendientesAprobar.length > 0 && <div className="mt-1 text-xs font-medium text-rose-deep">Ver detalle →</div>}
        </a>
      </div>
      <div id="aprobar" className="scroll-mt-4" />

      {cf.pendientesAprobar.length > 0 && (
        <Card className="mb-4 border-amber-300">
          <h2 className="mb-2 font-semibold">{aprueba ? "Para aprobar" : "Esperando aprobación de Joel o Mel"}</h2>
          <ul className="space-y-3">
            {cf.pendientesAprobar.map((m) => (
              <li key={m.id} className="rounded-lg bg-amber-50 p-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <b>{titulo(m)}</b> · {dmy(m.movement_date)}
                    {quien(m)}
                  </span>
                  <b className="text-lg">{plata(m.amount, m.currency)}</b>
                </div>
                <div className="text-xs text-soft">
                  Cargó {m.requested_by} · {fmtDateTime(m.requested_at)}
                  {m.notes ? ` · ${m.notes}` : ""}
                </div>
                {m.kind === "RETIRO" && m.amount > cf.saldo[m.currency] && (
                  <div className="mt-1 text-xs font-medium text-red-700">
                    ⚠ Es más de lo que figura en la caja fuerte ({plata(cf.saldo[m.currency], m.currency)}). Revisá si falta cargar algún ingreso.
                  </div>
                )}
                {aprueba && (
                  <form action={revisarMovimientoCF} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={m.id} />
                    <input name="nota" placeholder="Nota (obligatoria si rechazás)" className="min-w-[12rem] flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm" />
                    <SubmitButton name="decision" value="aprobar" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                      Aprobar
                    </SubmitButton>
                    <SubmitButton name="decision" value="rechazar" className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-red-700 hover:border-red-300">
                      Rechazar
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <details className="rounded-xl border border-emerald-200 bg-white p-4">
          <summary className="cursor-pointer text-lg font-semibold text-emerald-800">+ Ingresar dinero</summary>
          <div className="mt-4">
            <FormCajaFuerte tipo="INGRESO" porRetirar={cf.porRetirar} hoy={hoyAR()} directo={aprueba} />
          </div>
        </details>
        <details className="rounded-xl border border-red-200 bg-white p-4">
          <summary className="cursor-pointer text-lg font-semibold text-red-700">− Retirar dinero</summary>
          <div className="mt-4">
            <FormCajaFuerte tipo="RETIRO" porRetirar={cf.porRetirar} hoy={hoyAR()} directo={aprueba} />
          </div>
        </details>
      </div>

      <details id="traspaso" className="mb-4 rounded-xl border border-blush-100 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-rose-deep">⇄ Pasar a caja chica (o devolver a la caja fuerte)</summary>
        <form action={traspasarCajaChica} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium text-ink">¿Qué movés? *</label>
              <select name="sentido" required className={campo}>
                <option value="A_CAJA_CHICA">De la caja fuerte a la caja chica</option>
                <option value="DE_CAJA_CHICA">De la caja chica a la caja fuerte</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">Fecha *</label>
              <input type="date" name="fecha" defaultValue={hoyAR()} max={hoyAR()} required className={campo} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">Monto en pesos *</label>
              <input type="number" name="monto" min="1" step="any" inputMode="decimal" required className={campo} />
              <p className="mt-1 text-xs text-soft">En la caja fuerte: {pesos(cf.saldo.ARS)}</p>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium text-ink">¿Para qué? *</label>
              <input name="notas" required placeholder="ej. pagar flete, autorizó Joel" className={campo} />
            </div>
          </div>
          <SubmitButton className="rounded-lg bg-rose-deep px-5 py-2.5 font-semibold text-white hover:bg-rose-deeper">Registrar traspaso</SubmitButton>
          <p className="text-xs text-soft">
            Solo pesos. Cuenta al instante, sin esperar aprobación, y queda registrado con tu usuario. La caja chica del cierre de ese
            día lo suma (o lo resta) sola: no lo cargues también como ingreso de dinero ni como gasto.
          </p>
        </form>
      </details>

      <h2 id="historial" className="mb-2 scroll-mt-4 font-display text-2xl tracking-wide">Historial{moneda ? (moneda === "ARS" ? " en pesos" : " en dólares") : ""}</h2>
      {moneda && (
        <p className="mb-2 text-sm text-soft">
          Lo que suma y lo que resta en {moneda === "ARS" ? "pesos" : "dólares"}: así se llega al saldo ·{" "}
          <Link href="/caja/fuerte#historial" className="font-medium text-rose-deep hover:underline">
            Ver todo
          </Link>
        </p>
      )}
      <div className="space-y-2">
        {historial.map((h, i) =>
          "m" in h && h.m ? (
            <div key={h.m.id} className={`rounded-lg border bg-white p-3 text-sm ${h.m.status === "RECHAZADO" ? "border-line opacity-60" : "border-blush-100"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  <b>{dmy(h.fecha)}</b> · {titulo(h.m)}
                  {quien(h.m)}{" "}
                  {!esTraspaso(h.m.kind) && (
                    <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${ESTADO[h.m.status]}`}>{h.m.status.toLowerCase()}</span>
                  )}
                </span>
                <b className={sumaAlSaldo(h.m.kind) ? "text-emerald-700" : "text-red-700"}>
                  {sumaAlSaldo(h.m.kind) ? "+ " : "− "}
                  {plata(h.m.amount, h.m.currency)}
                </b>
              </div>
              <div className="text-xs text-soft">
                {esTraspaso(h.m.kind) ? `Lo hizo ${h.m.requested_by} el ${fmtDateTime(h.m.requested_at)}` : `Cargó ${h.m.requested_by}`}
                {h.m.reviewed_by && !esTraspaso(h.m.kind) ? ` · ${h.m.status === "APROBADO" ? "aprobó" : "rechazó"} ${h.m.reviewed_by} el ${fmtDateTime(h.m.reviewed_at!)}` : ""}
                {h.m.notes ? ` · ${h.m.notes}` : ""}
                {h.m.review_note ? ` · nota: ${h.m.review_note}` : ""}
              </div>
            </div>
          ) : "e" in h && h.e ? (
            <div key={`e${i}`} className="rounded-lg border border-blush-100 bg-white p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  <Link href={`/caja/${h.fecha}`} className="font-semibold text-rose-deep hover:underline">{dmy(h.fecha)}</Link> · Ingreso por cierre de caja
                  {h.e.cliente ? ` · ${h.e.cliente}` : ""}
                </span>
                <b className="text-emerald-700">
                  + {[h.e.ars ? pesos(h.e.ars) : "", h.e.usd ? dolares(h.e.usd) : ""].filter(Boolean).join(" · ")}
                </b>
              </div>
            </div>
          ) : null
        )}
        {historial.length === 0 && (
          <Card>
            <p className="text-sm text-soft">Todavía no hay movimientos en la caja fuerte.</p>
          </Card>
        )}
      </div>
      <IrAlDetalle />
    </div>
  );
}
