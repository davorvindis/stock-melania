// IVA: Marrudi SRL es Responsable Inscripto. Los costos se guardan netos (sin IVA, el IVA de las
// compras es crédito fiscal) y los precios de venta con IVA (lo que paga la clienta). Para el margen
// y la ganancia se compara siempre neto contra neto.

export const IVA_VENTA = 21; // % de IVA de los productos que vendemos

export const IVAS_PROVEEDOR = [
  [21, "IVA 21% (Factura A)"],
  [10.5, "IVA 10,5% (Factura A)"],
  [0, "Sin IVA (Factura C / no discrimina)"],
] as const;

// precio de venta (con IVA) → neto
export function sinIva(precioConIva: number, pct: number = IVA_VENTA): number {
  return precioConIva / (1 + pct / 100);
}

// costo neto → lo que se paga con IVA
export function conIva(neto: number, pct: number = IVA_VENTA): number {
  return neto * (1 + pct / 100);
}
