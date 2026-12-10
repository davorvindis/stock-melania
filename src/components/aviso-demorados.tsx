import { confirmarAvisoDemorados } from "@/lib/avisos-demorados-actions";
import type { PedidoDemorado } from "@/lib/avisos-demorados";
import { fmtQty } from "@/lib/types";
import { SubmitButton } from "@/components/submit-button";

// cartel grande que tapa la pantalla hasta tocar "Entendido"
const MAX = 5;

export function AvisoDemorados({ pedidos }: { pedidos: PedidoDemorado[] }) {
  if (!pedidos.length) return null;
  const uno = pedidos.length === 1;
  const visibles = pedidos.slice(0, MAX);
  const resto = pedidos.length - visibles.length;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="aviso-demorados-titulo">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border-4 border-red-500 bg-white p-5 shadow-2xl">
        <div className="text-center text-5xl">⚠️</div>
        <h2 id="aviso-demorados-titulo" className="mt-2 text-center font-display text-3xl leading-tight tracking-wide text-red-700 sm:text-4xl">
          {uno ? `El pedido #${pedidos[0].number ?? "?"} sigue sin armar` : `${pedidos.length} pedidos siguen sin armar`}
        </h2>
        <p className="mt-1 text-center text-sm text-soft">
          {uno ? "Está pagado hace" : "Están pagados hace"} más de 3 días hábiles.{" "}
          {uno ? "Revisalo hoy" : resto ? `Estos son los ${MAX} más atrasados: arrancá por ellos` : "Arrancá por el más atrasado"}. Si falta algo, ponelo en espera o avisale a Yura.
        </p>
        <ul className="mt-4 space-y-3">
          {visibles.map((p) => (
            <li key={p.id} className="rounded-xl border border-red-200 bg-red-50 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-display text-3xl leading-none text-red-800">#{p.number ?? "?"}</span>
                <span className="text-xs font-semibold text-red-700">pagado hace {p.dias} días hábiles</span>
              </div>
              <div className="mt-1 text-sm font-medium">
                {p.customer ?? "—"}
                {p.mayorista ? " · Mayorista" : ""} · {p.entrega}
              </div>
              {p.productos.length > 0 && (
                <ul className="mt-1 text-xs text-soft">
                  {p.productos.map((i, k) => (
                    <li key={k}>
                      {fmtQty(i.quantity)} × {i.name}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        {resto > 0 && (
          <p className="mt-3 text-center text-sm font-semibold text-red-700">
            y {resto} pedido{resto === 1 ? "" : "s"} más demorado{resto === 1 ? "" : "s"} en Pedidos Wix
          </p>
        )}
        <form action={confirmarAvisoDemorados} className="mt-4">
          {pedidos.map((p) => (
            <input key={p.id} type="hidden" name="id" value={p.id} />
          ))}
          <SubmitButton className="w-full rounded-xl bg-red-600 px-5 py-3 text-lg font-semibold text-white hover:bg-red-700">
            Entendido, {uno ? "voy al pedido" : "voy a los pedidos"}
          </SubmitButton>
          <p className="mt-2 text-center text-xs text-soft">Queda registrado que lo viste. Sale una vez por día mientras haya pedidos demorados.</p>
        </form>
      </div>
    </div>
  );
}
