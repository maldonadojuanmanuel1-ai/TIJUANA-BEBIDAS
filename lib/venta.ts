import { redondear } from "./dinero";
import type { Descuento, ItemVenta, Pago } from "./tipos";

export function montoDescuento(base: number, d: Descuento | null): number {
  if (!d || !(d.valor > 0)) return 0;
  const m = d.tipo === "%" ? (base * Math.min(d.valor, 100)) / 100 : d.valor;
  return redondear(Math.min(Math.max(m, 0), base));
}

export function brutoItem(it: ItemVenta): number {
  return redondear(it.precioUnit * it.cantidad);
}

export function subtotalItem(it: ItemVenta): number {
  const bruto = brutoItem(it);
  return redondear(bruto - montoDescuento(bruto, it.descuento));
}

export function calcularTotales(items: ItemVenta[], general: Descuento | null) {
  const bruto = redondear(items.reduce((s, it) => s + brutoItem(it), 0));
  const subtotal = redondear(items.reduce((s, it) => s + subtotalItem(it), 0));
  const descGeneral = montoDescuento(subtotal, general);
  const total = redondear(subtotal - descGeneral);
  const costo = redondear(items.reduce((s, it) => s + it.costoUnit * it.cantidad, 0));
  return {
    bruto,
    subtotal,
    descuentoItems: redondear(bruto - subtotal),
    descuentoGeneral: descGeneral,
    descuentoTotal: redondear(bruto - total),
    total,
    costo,
    ganancia: redondear(total - costo),
    unidades: items.reduce((s, it) => s + it.cantidad, 0),
  };
}

// Suma un producto al carrito; si ya está (y sin descuento distinto) suma cantidad.
export function agregarItem(items: ItemVenta[], nuevo: ItemVenta): ItemVenta[] {
  const i = items.findIndex((it) => it.productoId === nuevo.productoId);
  if (i === -1) return [...items, nuevo];
  const copia = [...items];
  copia[i] = { ...copia[i], cantidad: copia[i].cantidad + nuevo.cantidad };
  return copia;
}

// Vuelto: solo el efectivo puede dar vuelto.
export function calcularCobro(total: number, pagos: Pago[]) {
  const pagado = redondear(pagos.reduce((s, p) => s + p.monto, 0));
  const efectivo = redondear(pagos.filter((p) => p.medio === "efectivo").reduce((s, p) => s + p.monto, 0));
  const falta = redondear(Math.max(total - pagado, 0));
  const exceso = redondear(Math.max(pagado - total, 0));
  const vuelto = redondear(Math.min(exceso, efectivo));
  // Si sobra plata que no es efectivo, el cobro está mal cargado.
  const valido = falta === 0 && exceso === vuelto && total > 0;
  return { pagado, falta, vuelto, valido };
}
