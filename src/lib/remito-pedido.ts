import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { limpiar, renglones } from "./comprobante-preventa";
import { fmtDate, fmtQty } from "./types";

// Remito de un pedido de Wix para poner en la caja: lo que va en el paquete (lo armado del pedido
// + lo entregado por preventa con el mismo N°) y lo que queda pendiente. Sin precios.
// No toca la base: recibe los datos ya leídos.

export type RenglonRemito = { nombre: string; sku: string | null; cantidad: number };

export type DatosRemito = {
  numero: string;
  fechaPedido: string | null; // YYYY-MM-DD
  cliente: string;
  telefono: string | null;
  entrega: string | null; // ej. "ENVIO POR CORREO ARGENTINO"
  direccion: string | null;
  enCaja: RenglonRemito[];
  pendiente: RenglonRemito[];
};

const ROSA = rgb(0xa8 / 255, 0x57 / 255, 0x51 / 255);
const TINTA = rgb(0x2e / 255, 0x2e / 255, 0x2e / 255);
const SUAVE = rgb(0x6f / 255, 0x62 / 255, 0x60 / 255);
const LINEA = rgb(0xed / 255, 0xdb / 255, 0xd8 / 255);
const FONDO = rgb(0xfd / 255, 0xf6 / 255, 0xf5 / 255);

export function nombreArchivoRemito(d: Pick<DatosRemito, "numero">) {
  return `Remito-pedido-${d.numero.replace(/[^0-9A-Za-z]+/g, "")}.pdf`;
}

// hoy: fecha de emisión YYYY-MM-DD (Argentina)
export async function armarRemito(d: DatosRemito, logoPng: Uint8Array | null, hoy: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Remito pedido ${d.numero}`);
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
  const espacio = (alto: number) => {
    if (y - alto < M + 40) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };

  // encabezado
  if (img) {
    const alto = 46;
    page.drawImage(img, { x: M, y: y - alto + 6, width: (img.width / img.height) * alto, height: alto });
  } else {
    texto("Melania Professional", M, 18, neg, ROSA);
  }
  derecha("REMITO", W - M, 14, neg, ROSA);
  y -= 16;
  derecha(`Pedido N° ${d.numero}`, W - M, 10, neg);
  y -= 14;
  derecha(`Emitido el ${fmtDate(hoy)}`, W - M, 9, reg, SUAVE);
  y -= 18;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: ROSA });
  y -= 26;

  // datos del cliente y la entrega
  const dato = (etiqueta: string, valor: string, x: number, ancho: number) => {
    page.drawText(limpiar(etiqueta).toUpperCase(), { x, y: y + 12, size: 7.5, font: neg, color: SUAVE });
    const filas = renglones(valor, reg, 11, ancho);
    filas.forEach((f, i) => page.drawText(f, { x, y: y - i * 13, size: 11, font: reg, color: TINTA }));
    return filas.length;
  };
  const anchoCol = (W - 2 * M) / 2 - 10;
  let filas = Math.max(dato("Cliente", d.cliente, M, anchoCol), d.fechaPedido ? dato("Fecha del pedido", fmtDate(d.fechaPedido), M + anchoCol + 20, anchoCol) : 1);
  y -= 20 + filas * 13;
  if (d.telefono || d.entrega) {
    filas = Math.max(d.telefono ? dato("Teléfono", d.telefono, M, anchoCol) : 1, d.entrega ? dato("Entrega", d.entrega, M + anchoCol + 20, anchoCol) : 1);
    y -= 20 + filas * 13;
  }
  if (d.direccion) {
    filas = dato("Dirección de envío", d.direccion, M, W - 2 * M);
    y -= 20 + filas * 13;
  }
  y -= 4;

  // tabla de productos
  const colCant = W - M - 70;
  const tabla = (titulo: string, lista: RenglonRemito[], color = ROSA) => {
    espacio(60);
    texto(titulo, M, 9, neg, color);
    y -= 22;
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: FONDO });
    texto("PRODUCTO", M + 8, 8, neg, SUAVE);
    texto("CANTIDAD", colCant, 8, neg, SUAVE);
    y -= 22;
    for (const l of lista) {
      const fs = renglones(l.nombre, reg, 10, colCant - M - 20);
      espacio(fs.length * 13 + (l.sku ? 10 : 0) + 8);
      fs.forEach((f, i) => {
        texto(f, M + 8, 10);
        if (i === 0) texto(fmtQty(l.cantidad), colCant, 10, neg);
        y -= 13;
      });
      if (l.sku) {
        texto(l.sku, M + 8, 7.5, reg, SUAVE);
        y -= 10;
      }
      page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.5, color: LINEA });
      y -= 8;
    }
    espacio(20);
    texto("Total de unidades", M + 8, 9, reg, SUAVE);
    texto(fmtQty(lista.reduce((s, l) => s + l.cantidad, 0)), colCant, 9, neg, SUAVE);
    y -= 26;
  };

  if (d.enCaja.length) tabla("CONTENIDO DEL PAQUETE", d.enCaja);
  else {
    texto("Todavía no se armó ningún producto de este pedido.", M, 10, reg, SUAVE);
    y -= 26;
  }
  if (d.pendiente.length) tabla("QUEDA PENDIENTE (no va en este paquete)", d.pendiente, SUAVE);

  // constancia y firma
  espacio(90);
  const aviso = renglones(
    d.pendiente.length
      ? "Por favor revisá el contenido al recibirlo. Lo pendiente queda reservado a tu nombre y te avisamos cuando esté listo."
      : "Por favor revisá el contenido al recibirlo. Ante cualquier diferencia, escribinos.",
    reg,
    9.5,
    W - 2 * M - 24,
  );
  page.drawRectangle({ x: M, y: y - aviso.length * 13 + 2, width: W - 2 * M, height: aviso.length * 13 + 14, color: FONDO, borderColor: LINEA, borderWidth: 0.8 });
  y -= 2;
  for (const f of aviso) {
    texto(f, M + 12, 9.5);
    y -= 13;
  }
  y -= 40;
  espacio(30);
  page.drawLine({ start: { x: M, y }, end: { x: M + 200, y }, thickness: 0.6, color: SUAVE });
  page.drawLine({ start: { x: W - M - 200, y }, end: { x: W - M, y }, thickness: 0.6, color: SUAVE });
  y -= 12;
  texto("Armó", M, 8, reg, SUAVE);
  texto("Recibió (firma y aclaración)", W - M - 200, 8, reg, SUAVE);

  // pie
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const pie = limpiar(`Melania Professional · Remito pedido ${d.numero}${paginas.length > 1 ? ` · Página ${i + 1} de ${paginas.length}` : ""}`);
    p.drawText(pie, { x: (W - reg.widthOfTextAtSize(pie, 8)) / 2, y: M - 20, size: 8, font: reg, color: SUAVE });
  });

  return pdf.save();
}
