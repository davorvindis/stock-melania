import { SubmitButton } from "@/components/submit-button";
import { guardarCosto, eliminarCosto } from "@/lib/compras-actions";
import { COMPONENTES, type FilaCosto } from "@/lib/compras";
import { IVAS_PROVEEDOR } from "@/lib/iva";

const campo =
  "w-full rounded-lg border border-line bg-white px-2.5 py-2 text-sm focus:border-blush focus:outline-none focus:ring-2 focus:ring-blush-100";
const etiqueta = "mb-1 block text-xs font-medium text-soft";

// Alta/edición de un ítem de costo en un mes. El costo total es la suma de los componentes y se
// guarda neto (sin IVA). Hay que elegir si los montos tipeados son netos o con IVA: si son con IVA,
// se pasan a neto al guardar. Sin opción por defecto, para no dividir dos veces sin querer.
export function CostoForm({
  periodo,
  fila,
  productos,
  proveedores,
  items = [],
}: {
  periodo: string;
  fila?: FilaCosto;
  items?: string[]; // ítems del mes, para armar un combo
  productos: { id: string; name: string }[];
  proveedores: { id: string; name: string }[];
}) {
  const combo = fila?.compuesto ?? [];
  const esCombo = combo.length > 0;
  const opciones = items.filter((i) => i !== fila?.item);
  return (
    <div className="space-y-3">
      <form action={guardarCosto} className="space-y-3">
        <input type="hidden" name="periodo" value={periodo} />
        {fila && <input type="hidden" name="costo" value={fila.id} />}
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <label className={etiqueta}>Ítem *</label>
            <input type="text" name="item" required defaultValue={fila?.item ?? ""} className={campo} />
          </div>
          <div>
            <label className={etiqueta}>Producto del sistema</label>
            <select name="producto" defaultValue={fila?.product_id ?? ""} className={campo}>
              <option value="">Sin vincular</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={etiqueta}>Proveedor</label>
            <select name="proveedor" defaultValue={fila?.supplier_id ?? ""} className={campo}>
              <option value="">—</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <details open={esCombo} className="rounded-lg border border-blush-100 bg-white p-2.5">
          <summary className="cursor-pointer text-xs font-medium text-rose-deep">
            {esCombo ? "Es un combo: su costo es la suma de estos ítems" : "¿Es un combo? Armalo con ítems de este mes"}
          </summary>
          <p className="mt-1 text-[11px] text-soft">
            El costo de un combo se calcula solo, sumando los componentes de sus ítems de este mes (× cantidad), y se actualiza cada vez que se
            guarda uno de ellos. Para que deje de ser combo, dejá los ítems vacíos.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-2">
                <select name={`combo_item_${i}`} defaultValue={combo[i]?.item ?? ""} className={campo}>
                  <option value="">—</option>
                  {opciones.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  name={`combo_cant_${i}`}
                  min="0.01"
                  step="0.01"
                  defaultValue={combo[i]?.cantidad ?? 1}
                  aria-label="Cantidad"
                  className={`${campo} w-20 shrink-0`}
                />
              </div>
            ))}
          </div>
        </details>
        <div className="grid gap-2 rounded-lg border border-blush-100 bg-white p-2.5 sm:grid-cols-2">
          <div>
            <label className={etiqueta}>IVA que factura el proveedor</label>
            <select name="iva_pct" defaultValue={String(fila?.iva_pct ?? 21)} className={campo}>
              {IVAS_PROVEEDOR.map(([v, l]) => (
                <option key={v} value={String(v)}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend className={etiqueta}>Los montos de abajo son… *</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1.5 text-sm">
              <label className="flex items-center gap-1.5">
                <input type="radio" name="montos" value="neto" required={!esCombo} /> sin IVA (neto)
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" name="montos" value="con_iva" required={!esCombo} /> con IVA incluido (los paso a neto)
              </label>
            </div>
            {fila && <p className="mt-1 text-[11px] text-soft">Los que ves cargados ya están sin IVA.</p>}
            {esCombo && <p className="mt-1 text-[11px] text-soft">En un combo no hace falta: los montos se calculan solos.</p>}
          </fieldset>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {COMPONENTES.map(([k, l]) => (
            <div key={k}>
              <label className={etiqueta}>{l} ($)</label>
              <input
                type="number"
                name={k}
                min="0"
                step="0.01"
                defaultValue={fila?.[k] ?? ""}
                readOnly={esCombo}
                title={esCombo ? "Se calcula solo: suma de los ítems del combo" : undefined}
                className={campo}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <label className={etiqueta}>
              Precio de venta minorista, con IVA ($){fila?.product_id ? " — si el producto tiene precio en la lista, se usa ese" : ""}
            </label>
            <input type="number" name="precio" min="0" step="0.01" defaultValue={fila?.sale_price ?? ""} className={campo} />
          </div>
          <div>
            <label className={etiqueta}>Cotización (fecha o mes)</label>
            <input type="text" name="cotizacion" defaultValue={fila?.quote_note ?? ""} placeholder="ej. 10/2026" className={campo} />
          </div>
          <div>
            <label className={etiqueta}>Notas</label>
            <input type="text" name="notas" defaultValue={fila?.notes ?? ""} placeholder="ej. subió el envase" className={campo} />
          </div>
        </div>
        <SubmitButton className="rounded-lg bg-rose-deep px-4 py-2 text-sm font-semibold text-white hover:bg-rose-deeper">
          {fila ? "Guardar" : "Agregar ítem"}
        </SubmitButton>
      </form>
      {fila && (
        <form action={eliminarCosto}>
          <input type="hidden" name="costo" value={fila.id} />
          <input type="hidden" name="periodo" value={periodo} />
          <SubmitButton className="text-xs font-medium text-red-700 hover:underline">
            Quitar este ítem de este mes
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
