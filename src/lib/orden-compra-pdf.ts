import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { limpiar, renglones } from "./comprobante-preventa";
import { fmtDate, fmtQty } from "./types";

// PDF de una orden de compra, para mandarle al proveedor. Solo lleva lo que el proveedor tiene que ver:
// NO salen lo recibido, los pagos, los cheques, los fletes ni las notas internas de la orden.

export type DatosOrdenPdf = {
  id: string;
  order_date: string;
  expected_date: string | null;
  supplier: { name: string; legal_name: string | null; cuit: string | null; contact: string | null; email: string | null };
  lines: { description: string; kind: string | null; quantity: number | null; unit: string | null; unit_cost: number | null }[];
};

const ROSA = rgb(0xa8 / 255, 0x57 / 255, 0x51 / 255);
const TINTA = rgb(0x2e / 255, 0x2e / 255, 0x2e / 255);
const SUAVE = rgb(0x6f / 255, 0x62 / 255, 0x60 / 255);
const LINEA = rgb(0xed / 255, 0xdb / 255, 0xd8 / 255);
const FONDO = rgb(0xfd / 255, 0xf6 / 255, 0xf5 / 255);

const pesos = (n: number) => "$ " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// las órdenes no tienen número propio: fecha + primeras letras del identificador (no cambia nunca)
export const refOrden = (o: Pick<DatosOrdenPdf, "id" | "order_date">) =>
  `${o.order_date.slice(0, 10).replace(/-/g, "")}-${o.id.slice(0, 4).toUpperCase()}`;

export function nombreArchivoOrden(o: { id: string; order_date: string; supplier: { name: string } }) {
  const prov = limpiar(o.supplier.name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `Orden-de-compra-${prov}-${refOrden(o)}.pdf`;
}

export async function armarOrdenPdf(
  o: DatosOrdenPdf,
  op: { precios: boolean; entrega: string; observaciones: string },
  logoPng: Uint8Array | null
): Promise<Uint8Array> {
  const ref = refOrden(o);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Orden de compra ${ref}`);
  pdf.setAuthor("Melania Professional");
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const img = logoPng ? await pdf.embedPng(logoPng).catch(() => null) : null;

  const W = 595.28, H = 841.89, M = 48; // A4
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const texto = (t: string, x: number, size = 10, font = reg, color = TINTA) => page.drawText(limpiar(t), { x, y, size, font, color });
  const derecha = (t: string, xDer: number, size = 10, font = reg, color = TINTA) => {
    const s = limpiar(t);
    page.drawText(s, { x: xDer - font.widthOfTextAtSize(s, size), y, size, font, color });
  };
  // devuelve true si tuvo que pasar de hoja
  const espacio = (alto: number) => {
    if (y - alto >= M + 20) return false;
    page = pdf.addPage([W, H]);
    y = H - M;
    return true;
  };

  // encabezado
  if (img) {
    const alto = 46;
    page.drawImage(img, { x: M, y: y - alto + 6, width: (img.width / img.height) * alto, height: alto });
  } else {
    texto("Melania Professional", M, 18, neg, ROSA);
  }
  derecha("ORDEN DE COMPRA", W - M, 13, neg, ROSA);
  y -= 16;
  derecha(`Ref. ${ref}`, W - M, 10, neg);
  y -= 14;
  derecha(`Fecha del pedido: ${fmtDate(o.order_date)}`, W - M, 9, reg, SUAVE);
  y -= 32;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: ROSA });
  y -= 22;

  // proveedor y comprador, en dos columnas
  const col2 = 320;
  const s = o.supplier;
  const bloque = (titulo: string, filas: string[], x: number, ancho: number) => {
    let yy = y;
    page.drawText(titulo, { x, y: yy, size: 7.5, font: neg, color: SUAVE });
    yy -= 15;
    filas.forEach((f, i) => {
      for (const r of renglones(f, i ? reg : neg, i ? 9.5 : 11, ancho)) {
        page.drawText(r, { x, y: yy, size: i ? 9.5 : 11, font: i ? reg : neg, color: TINTA });
        yy -= 13;
      }
    });
    return yy;
  };
  const yProv = bloque(
    "PROVEEDOR",
    [
      s.legal_name || s.name,
      ...(s.legal_name && s.legal_name !== s.name ? [s.name] : []),
      ...(s.cuit ? [`CUIT ${s.cuit}`] : []),
      ...(s.contact ? [`Contacto: ${s.contact}`] : []),
      ...(s.email ? [s.email] : []),
    ],
    M,
    col2 - M - 20
  );
  const yComp = bloque("COMPRADOR", ["Marrudi SRL", "Melania Professional", "CUIT 33-71598683-9", "Responsable Inscripto"], col2, W - M - col2);
  y = Math.min(yProv, yComp) - 10;
  if (o.expected_date) {
    texto("Entrega estimada:", M, 10, neg);
    texto(fmtDate(o.expected_date), M + 95, 10);
    y -= 16;
  }
  if (op.entrega.trim()) {
    texto("Entregar en:", M, 10, neg);
    for (const f of renglones(op.entrega, reg, 10, W - 2 * M - 95)) {
      texto(f, M + 95, 10);
      y -= 13;
    }
    y -= 3;
  }
  y -= 8;

  // ítems
  const xCant = op.precios ? 335 : W - M - 8; // las columnas numéricas van alineadas a la derecha
  const xUnit = 425, xTot = W - M - 8;
  const anchoDesc = xCant - 105 - M;
  const cabecera = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: FONDO });
    texto("DETALLE", M + 8, 8, neg, SUAVE);
    derecha("CANTIDAD", xCant, 8, neg, SUAVE);
    if (op.precios) {
      derecha("PRECIO UNIT.", xUnit, 8, neg, SUAVE);
      derecha("SUBTOTAL", xTot, 8, neg, SUAVE);
    }
    y -= 22;
  };
  cabecera();
  let total = 0;
  let sinPrecio = 0;
  for (const l of o.lines) {
    const filas = renglones(l.description, reg, 10, anchoDesc);
    const extra = l.kind ? renglones(l.kind, reg, 8.5, anchoDesc) : [];
    if (espacio(filas.length * 13 + extra.length * 12 + 8)) cabecera();
    filas.forEach((f, i) => {
      texto(f, M + 8);
      if (i === 0) {
        derecha(l.quantity != null ? `${fmtQty(l.quantity)} ${l.unit ?? ""}` : "a confirmar", xCant, 10, neg);
        if (op.precios) {
          if (l.unit_cost != null) derecha(pesos(Number(l.unit_cost)), xUnit);
          else derecha("a confirmar", xUnit, 9, reg, SUAVE);
          if (l.unit_cost != null && l.quantity != null) derecha(pesos(Number(l.unit_cost) * Number(l.quantity)), xTot);
          else derecha("—", xTot, 10, reg, SUAVE);
        }
      }
      y -= 13;
    });
    for (const f of extra) {
      texto(f, M + 8, 8.5, reg, SUAVE);
      y -= 12;
    }
    if (l.unit_cost != null && l.quantity != null) total += Number(l.unit_cost) * Number(l.quantity);
    else sinPrecio++;
    page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.5, color: LINEA });
    y -= 9;
  }
  // si falta algún precio no se muestra un total: sería menor al real
  if (op.precios && o.lines.length > 0 && sinPrecio === 0) {
    y -= 6;
    espacio(24);
    derecha("Total", xUnit, 11, neg);
    derecha(pesos(total), xTot, 12, neg, ROSA);
    y -= 18;
  }

  // observaciones: lo que se escribió al descargar (respeta los renglones)
  const obs = op.observaciones.split(/\r?\n/).flatMap((t) => (t.trim() ? renglones(t, reg, 10, W - 2 * M) : [""]));
  if (op.observaciones.trim()) {
    y -= 16;
    espacio(40);
    texto("OBSERVACIONES", M, 9, neg, ROSA);
    y -= 16;
    for (const f of obs) {
      espacio(14);
      if (f) texto(f, M);
      y -= 14;
    }
  }

  // pie en todas las páginas
  const hojas = pdf.getPages();
  hojas.forEach((p, i) => {
    const pie = limpiar(`Melania Professional · Orden de compra ${ref}${hojas.length > 1 ? ` · Hoja ${i + 1} de ${hojas.length}` : ""}`);
    p.drawText(pie, { x: (W - reg.widthOfTextAtSize(pie, 8)) / 2, y: M - 20, size: 8, font: reg, color: SUAVE });
  });
  return pdf.save();
}
