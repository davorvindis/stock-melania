import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { CANAL_LABEL, versusNormal, type Canal, type ResumenCampania, type Totales } from "./black-friday";
import { limpiar, renglones } from "./comprobante-preventa";
import { fmtDate, fmtDateTime, fmtQty } from "./types";

// PDF del resumen de una campaña de descuentos (Black Friday, etc.) para analizarlo después.
// Muestra lo mismo que /ventas/eventos/[slug]: la plata solo si `montos` (Joel y Mel).
// No toca la base: recibe el resumen ya calculado.

const ROSA = rgb(0xa8 / 255, 0x57 / 255, 0x51 / 255);
const TINTA = rgb(0x2e / 255, 0x2e / 255, 0x2e / 255);
const SUAVE = rgb(0x6f / 255, 0x62 / 255, 0x60 / 255);
const LINEA = rgb(0xed / 255, 0xdb / 255, 0xd8 / 255);
const FONDO = rgb(0xfd / 255, 0xf6 / 255, 0xf5 / 255);

const pesos = (n: number) => "$ " + Math.round(n).toLocaleString("es-AR");
const fmtFecha = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
const pct = (parte: number, todo: number) => (todo > 0 ? `${Math.round((parte / todo) * 100)}%` : "-");

type Col = { titulo: string; ancho: number; derecha?: boolean };

export function nombreArchivoCampania(r: ResumenCampania) {
  return `Resumen-${r.campania.slug}.pdf`;
}

export async function armarPdfCampania(r: ResumenCampania, montos: boolean, logoPng: Uint8Array | null): Promise<Uint8Array> {
  const c = r.campania;
  const enCurso = r.estado === "EN_CURSO";
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Resumen ${c.nombre} ${fmtFecha(c.desde)} al ${fmtFecha(c.hasta)}`);
  pdf.setAuthor("Melania Professional");
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const img = logoPng ? await pdf.embedPng(logoPng).catch(() => null) : null;

  const W = 841.89, H = 595.28, M = 40; // A4 apaisada (entran las tablas)
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const texto = (t: string, x: number, size = 10, font: PDFFont = reg, color = TINTA) => page.drawText(limpiar(t), { x, y, size, font, color });
  const derecha = (t: string, xDer: number, size = 10, font: PDFFont = reg, color = TINTA) => {
    const s = limpiar(t);
    page.drawText(s, { x: xDer - font.widthOfTextAtSize(s, size), y, size, font, color });
  };
  const nuevaPagina = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
  };
  const espacio = (alto: number) => {
    if (y - alto < M + 20) nuevaPagina();
  };
  const parrafo = (t: string, size = 9.5, font: PDFFont = reg, color = TINTA) => {
    for (const f of renglones(t, font, size, W - 2 * M)) {
      espacio(size + 4);
      texto(f, M, size, font, color);
      y -= size + 4;
    }
  };
  const titulo = (t: string) => {
    espacio(60);
    y -= 8;
    texto(t.toUpperCase(), M, 10, neg, ROSA);
    y -= 16;
  };

  // tabla: la primera columna puede ocupar varios renglones; `sub` va abajo en chico (ej. el SKU)
  const tabla = (cols: Col[], filas: { celdas: string[]; sub?: string; negrita?: boolean }[]) => {
    const total = cols.reduce((s, k) => s + k.ancho, 0);
    const escala = (W - 2 * M) / total;
    const anchos = cols.map((k) => k.ancho * escala);
    const xs = anchos.map((_, i) => M + anchos.slice(0, i).reduce((s, a) => s + a, 0));
    const encabezado = () => {
      page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 18, color: FONDO });
      cols.forEach((k, i) => {
        if (k.derecha) derecha(k.titulo.toUpperCase(), xs[i] + anchos[i] - 6, 7, neg, SUAVE);
        else texto(k.titulo.toUpperCase(), xs[i] + 6, 7, neg, SUAVE);
      });
      y -= 18;
    };
    espacio(40);
    encabezado();
    for (const f of filas) {
      const font = f.negrita ? neg : reg;
      const lineas = renglones(f.celdas[0], font, 9, anchos[0] - 12);
      const alto = lineas.length * 11 + (f.sub ? 9 : 0) + 6;
      if (y - alto < M + 20) {
        nuevaPagina();
        encabezado();
      }
      const yIni = y;
      lineas.forEach((l) => {
        texto(l, xs[0] + 6, 9, font);
        y -= 11;
      });
      if (f.sub) {
        texto(f.sub, xs[0] + 6, 7, reg, SUAVE);
        y -= 9;
      }
      const yFin = y;
      y = yIni;
      f.celdas.slice(1).forEach((v, j) => {
        const i = j + 1;
        if (cols[i].derecha) derecha(v, xs[i] + anchos[i] - 6, 9, font);
        else texto(v, xs[i] + 6, 9, font);
      });
      y = yFin - 6;
      page.drawLine({ start: { x: M, y: y + 3 }, end: { x: W - M, y: y + 3 }, thickness: 0.5, color: LINEA });
    }
  };

  // ── encabezado
  if (img) {
    const alto = 40;
    page.drawImage(img, { x: M, y: y - alto + 6, width: (img.width / img.height) * alto, height: alto });
  } else {
    texto("Melania Professional", M, 16, neg, ROSA);
  }
  derecha(`RESUMEN ${c.nombre.toUpperCase()}`, W - M, 14, neg, ROSA);
  y -= 16;
  derecha(`Del ${fmtDate(c.desde)} al ${fmtDate(c.hasta)} · ${enCurso ? "en curso" : "terminado"}`, W - M, 10);
  y -= 13;
  derecha(`Datos al ${fmtDateTime(r.actualizado)}${montos ? "" : " · sin montos"}`, W - M, 8.5, reg, SUAVE);
  y -= 14;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: ROSA });
  y -= 18;

  parrafo(
    `Pedidos pagados de Wix (web, Store por el POS y mayoristas). "Normal" es el promedio de los mismos días de las ${c.semanasBase} semanas anteriores` +
      `${enCurso ? ", hasta el mismo día y hora" : ""}. Un producto está "en promo" si se cobró por debajo del precio de lista de Wix.` +
      `${montos ? " Facturado sin envío. El margen es sobre el costo cargado en Costos." : ""}`,
    9,
    reg,
    SUAVE,
  );

  // ── resumen
  titulo("Resumen");
  const vs = (a: number, b: number, fmt: (n: number) => string) => `${fmt(b)}${versusNormal(a, b) ? `  (${versusNormal(a, b)})` : ""}`;
  const q = (n: number) => fmtQty(Math.round(n));
  const filaRes = (nombre: string, t: Totales, b: Totales, negrita = false) => ({
    negrita,
    celdas: [
      nombre,
      fmtQty(t.pedidos),
      vs(t.pedidos, b.pedidos, q),
      fmtQty(t.unidades),
      vs(t.unidades, b.unidades, q),
      ...(montos ? [pesos(t.monto), vs(t.monto, b.monto, pesos)] : []),
    ],
  });
  tabla(
    [
      { titulo: "", ancho: 170 },
      { titulo: "Pedidos", ancho: 55, derecha: true },
      { titulo: "Normal", ancho: 95, derecha: true },
      { titulo: "Unidades", ancho: 60, derecha: true },
      { titulo: "Normal", ancho: 95, derecha: true },
      ...(montos ? [{ titulo: "Facturado", ancho: 90, derecha: true }, { titulo: "Normal", ancho: 125, derecha: true }] : []),
    ],
    [
      filaRes("Minorista (web + Store)", r.minorista, r.baseMinorista, true),
      filaRes("Total con mayoristas", r.total, r.base),
      ...(Object.keys(CANAL_LABEL) as Canal[]).map((k) => filaRes(CANAL_LABEL[k], r.porCanal[k], r.basePorCanal[k])),
      ...r.porDia.map((d) => filaRes(`${d.label} (minorista)`, d.totales, d.base)),
    ],
  );
  if (r.aCobrar.pedidos > 0) {
    y -= 4;
    parrafo(`Además hay ${r.aCobrar.pedidos} pedido(s) esperando el pago${montos ? ` (${pesos(r.aCobrar.monto)})` : ""}: no están sumados.`, 8.5, reg, SUAVE);
  }

  // ── productos en promo
  titulo("Productos en promo (web + Store)");
  const pt = r.promoTotales;
  const descuento = pt.montoLista - pt.monto;
  const margen = pt.montoConCosto - pt.costoConocido;
  parrafo(
    `${r.promo.length} producto(s), ${fmtQty(pt.unidades)} u. vendidas` +
      (montos
        ? ` · cobrado ${pesos(pt.monto)} · a precio de lista hubiera sido ${pesos(pt.montoLista)} · descuento dado ${pesos(descuento)}` +
          (pt.montoConCosto > 0 ? ` · margen sin IVA sobre costo ${pesos(margen)} (${pct(margen, pt.montoConCosto)})` : "") +
          (pt.sinCosto > 0 ? ` · ${pt.sinCosto} producto(s) sin costo cargado (el margen se calcula con los demás)` : "")
        : "") +
      ".",
    9,
  );
  y -= 4;
  if (r.promo.length === 0) {
    parrafo("No se vendió ningún producto con descuento.", 9, reg, SUAVE);
  } else {
    tabla(
      [
        { titulo: "Producto", ancho: montos ? 230 : 330 },
        { titulo: "Desc.", ancho: 45, derecha: true },
        { titulo: "Unidades", ancho: 60, derecha: true },
        { titulo: "Normal", ancho: 95, derecha: true },
        ...(montos
          ? [
              { titulo: "Cobrado", ancho: 75, derecha: true },
              { titulo: "Descuento", ancho: 75, derecha: true },
              { titulo: "Costo", ancho: 75, derecha: true },
              { titulo: "Margen", ancho: 95, derecha: true },
            ]
          : []),
      ],
      r.promo.map((p) => ({
        sub: p.sku,
        celdas: [
          p.nombre,
          `-${Math.round(p.descuentoPct)}%`,
          fmtQty(p.unidades),
          vs(p.unidades, p.baseUnidades, (n) => fmtQty(Math.round(n * 10) / 10)),
          ...(montos
            ? [
                pesos(p.monto),
                pesos(p.montoLista - p.monto),
                p.costo !== null ? pesos(p.costo) : "sin cargar",
                p.costo !== null ? `${pesos(p.monto - p.costo)} (${pct(p.monto - p.costo, p.monto)})` : "-",
              ]
            : []),
        ],
      })),
    );
  }

  // ── otros productos
  if (r.otros.length > 0) {
    titulo("Otros productos vendidos sin descuento (web + Store)");
    tabla(
      [
        { titulo: "Producto", ancho: 420 },
        { titulo: "SKU", ancho: 200 },
        { titulo: "Unidades", ancho: 70, derecha: true },
        ...(montos ? [{ titulo: "Cobrado", ancho: 90, derecha: true }] : []),
      ],
      r.otros.map((p) => ({ celdas: [p.nombre, p.sku, fmtQty(p.unidades), ...(montos ? [pesos(p.monto)] : [])] })),
    );
  }

  // pie con número de página
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = limpiar(`Melania Professional · Resumen ${c.nombre} ${fmtFecha(c.desde)} al ${fmtFecha(c.hasta)} · Página ${i + 1} de ${paginas.length}`);
    p.drawText(pie, { x: (W - reg.widthOfTextAtSize(pie, 8)) / 2, y: M - 22, size: 8, font: reg, color: SUAVE });
  });

  return pdf.save();
}
