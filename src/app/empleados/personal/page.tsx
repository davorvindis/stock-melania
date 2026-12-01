import { requireSection } from "@/lib/auth";
import { EMPLEADORES, ESQUEMAS, antiguedadTexto, dadoDeBaja, finPeriodoPrueba, getDocumentosArca, getPersonas, nombre, pesos, type DocArca, type Persona, type TipoArca } from "@/lib/empleados";
import { darDeBaja, deshacerBaja, guardarPersona, subirDocumentoArca } from "@/lib/empleados-actions";
import { fmtDate } from "@/lib/types";
import { Card, Flash, PageTitle, input, label } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { InputArchivo } from "@/components/input-archivo";
import { Pestanias } from "../pestanias";

export const dynamic = "force-dynamic";

const boton = "rounded-lg bg-rose-deep px-6 py-3 text-base font-semibold text-white hover:bg-rose-deeper";
const botonChico = "rounded-lg border border-rose-deep px-3 py-1.5 text-sm font-semibold text-rose-deep hover:bg-blush-50";
const hoyAR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

// alta / baja de ARCA: ver el que está y subir o reemplazar
function DocumentoArca({ p, tipo, doc }: { p: Persona; tipo: TipoArca; doc?: DocArca }) {
  const nombreTipo = tipo === "ALTA" ? "Alta" : "Baja";
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{nombreTipo} de ARCA</span>
        {doc ? (
          <a href={`/api/empleados/arca?id=${p.id}&tipo=${tipo}`} target="_blank" className="text-sm text-rose-deep hover:underline">
            Ver {nombreTipo.toLowerCase()}
            {doc.subido && <span className="text-soft"> (subida {fmtDate(doc.subido.slice(0, 10))})</span>}
          </a>
        ) : (
          <span className="text-sm text-soft">sin cargar</span>
        )}
      </div>
      <form action={subirDocumentoArca} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="tipo" value={tipo} />
        <InputArchivo name="archivo" required accept="application/pdf,image/*" />
        <SubmitButton className={botonChico}>{doc ? "Reemplazar" : "Subir"}</SubmitButton>
      </form>
    </div>
  );
}

function FormPersona({ p }: { p?: Persona }) {
  return (
    <form action={guardarPersona} className="grid gap-3 md:grid-cols-2">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div>
        <label className={label}>Nombre y apellido (como va en el mensaje)</label>
        <input name="nombre_completo" required defaultValue={p?.full_name ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Nombre corto (Faltas y Vacaciones)</label>
        <input name="nombre" defaultValue={p?.name ?? ""} className={input} placeholder="Si lo dejás vacío, el primer nombre" />
      </div>
      <div>
        <label className={label}>Empleador</label>
        <select name="empleador" defaultValue={p?.employer ?? "MARRUDI"} className={input}>
          {Object.entries(EMPLEADORES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Cómo cobra</label>
        <select name="esquema" defaultValue={p?.pay_scheme ?? "CONVENIO"} className={input}>
          {Object.entries(ESQUEMAS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Básico / en mano $ (vigente)</label>
        <input name="monto" inputMode="decimal" defaultValue={pesos(p?.base_amount ?? null)} className={input} placeholder="Vacío si lo calcula la contadora" />
      </div>
      <div>
        <label className={label}>Valor hora $</label>
        <input name="valor_hora" inputMode="decimal" defaultValue={pesos(p?.hourly_rate ?? null)} className={input} placeholder="Solo si cobra por hora" />
      </div>
      <div>
        <label className={label}>Fecha de ingreso</label>
        <input type="date" name="ingreso" defaultValue={p?.start_date ?? ""} className={input} />
      </div>
      <div className="md:col-span-2">
        <label className={label}>Notas</label>
        <textarea name="notas" rows={2} defaultValue={p?.notes ?? ""} className={input} placeholder="Acuerdos, horario, lo que convenga recordar" />
      </div>
      <div>
        <label className={label}>Orden en el mensaje</label>
        <input name="orden" type="number" min={0} max={999} defaultValue={p?.sort_order ?? 100} className={input} />
      </div>
      <div className="flex items-end">
        <SubmitButton className={boton}>{p ? "Guardar cambios" : "Agregar persona"}</SubmitButton>
      </div>
    </form>
  );
}

export default async function Personal({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireSection("empleados");
  const sp = await searchParams;
  const personas = await getPersonas();
  const hoy = hoyAR();
  const arca = await getDocumentosArca(personas.map((p) => p.id));
  // por antigüedad: los que hace más que trabajan primero (sin fecha de ingreso, al final)
  const activos = personas
    .filter((p) => !dadoDeBaja(p, hoy))
    .sort((a, b) => (a.start_date ?? "9999").localeCompare(b.start_date ?? "9999") || nombre(a).localeCompare(nombre(b)));
  const bajas = personas.filter((p) => dadoDeBaja(p, hoy)).sort((a, b) => (b.end_date ?? "").localeCompare(a.end_date ?? ""));

  const Tarjeta = ({ p }: { p: Persona }) => {
    const baja = dadoDeBaja(p, hoy);
    const docs = arca.get(p.id) ?? {};
    const prueba = baja ? null : finPeriodoPrueba(p, hoy);
    return (
      <Card>
        <details>
          <summary className="cursor-pointer list-none">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold text-ink">{nombre(p)}</h3>
              <span className="text-sm text-rose-deep">Editar</span>
            </div>
            <div className="mt-1 text-sm text-soft">
              {EMPLEADORES[p.employer]} · {ESQUEMAS[p.pay_scheme].label}
              {p.base_amount !== null && ` · $${pesos(p.base_amount)}`}
              {p.hourly_rate !== null && ` · $${pesos(p.hourly_rate)}/hora`}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-soft">
              {p.start_date && <span>Ingresó {fmtDate(p.start_date)}</span>}
              {p.start_date && (
                <span className="font-medium text-ink">
                  {baja && p.end_date
                    ? `Trabajó ${antiguedadTexto(p.start_date, p.end_date)}`
                    : `Trabaja hace ${antiguedadTexto(p.start_date, hoy)}`}
                </span>
              )}
              {!baja && p.start_date && (
                prueba ? (
                  <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 font-medium text-amber-800">
                    En período de prueba hasta el {fmtDate(prueba)}
                  </span>
                ) : (
                  <span className="whitespace-nowrap rounded-full bg-emerald-50 px-2 font-medium text-emerald-700">Tiempo indeterminado</span>
                )
              )}
              {p.end_date && (
                <span className={baja ? "" : "font-medium text-rose-deep"}>
                  {baja ? `Último día ${fmtDate(p.end_date)}` : `Baja programada: último día ${fmtDate(p.end_date)}`}
                </span>
              )}
              <span>
                ARCA: alta {docs.ALTA ? "✓" : "falta"}
                {p.end_date && <> · baja {docs.BAJA ? "✓" : "falta"}</>}
              </span>
            </div>
          </summary>
          <div className="mt-4 space-y-4 border-t border-line pt-4">
            <FormPersona p={p} />

            <div>
              <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-soft">Documentos de ARCA</h4>
              <div className="grid gap-2 md:grid-cols-2">
                <DocumentoArca p={p} tipo="ALTA" doc={docs.ALTA} />
                {(p.end_date || docs.BAJA) && <DocumentoArca p={p} tipo="BAJA" doc={docs.BAJA} />}
              </div>
            </div>

            {p.end_date ? (
              <div className="rounded-lg bg-blush-50 p-3 text-sm">
                <p>
                  {baja ? "De baja" : "Baja cargada"}: último día de trabajo <strong>{fmtDate(p.end_date)}</strong>. El mes de la baja el mensaje a la contadora
                  la avisa; desde el mes siguiente ya no aparece.
                </p>
                <form action={deshacerBaja} className="mt-2">
                  <input type="hidden" name="id" value={p.id} />
                  <SubmitButton className={botonChico}>Deshacer la baja</SubmitButton>
                </form>
              </div>
            ) : (
              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold text-rose-deep">Dar de baja</summary>
                <form action={darDeBaja} className="mt-3 grid gap-3 md:grid-cols-2">
                  <input type="hidden" name="id" value={p.id} />
                  <div>
                    <label className={label}>Último día de trabajo *</label>
                    <input type="date" name="ultimo_dia" required className={input} />
                  </div>
                  <div>
                    <label className={label}>Baja de ARCA (opcional, la podés subir después)</label>
                    <InputArchivo name="archivo" accept="application/pdf,image/*" />
                  </div>
                  <p className="text-xs text-soft md:col-span-2">
                    Ese mes el mensaje a la contadora dice que trabajó hasta ese día y que hay que darle la baja. Desde el mes siguiente ya no aparece en
                    Novedades, Faltas ni Vacaciones. El historial queda guardado.
                  </p>
                  <div>
                    <SubmitButton className={boton}>Dar de baja</SubmitButton>
                  </div>
                </form>
              </details>
            )}
          </div>
        </details>
      </Card>
    );
  };

  return (
    <div>
      <PageTitle>Empleados</PageTitle>
      <Pestanias activa="/empleados/personal" />
      <Flash ok={sp.ok} error={sp.error} />
      <p className="mb-4 text-sm text-soft">
        La ficha de cada persona: quién la emplea, cómo cobra, el monto vigente (con eso se precarga cada mes) y el alta y la baja de ARCA.
        Para una baja, tocá la persona → <strong>Dar de baja</strong>: ese mes el mensaje a la contadora avisa la baja y después deja de aparecer.
      </p>

      <Card className="mb-4">
        <details>
          <summary className="cursor-pointer font-semibold text-rose-deep">+ Agregar persona</summary>
          <div className="mt-4"><FormPersona /></div>
        </details>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        {activos.map((p) => <Tarjeta key={p.id} p={p} />)}
      </div>

      {bajas.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-soft">Dados de baja</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {bajas.map((p) => <Tarjeta key={p.id} p={p} />)}
          </div>
        </>
      )}
    </div>
  );
}
