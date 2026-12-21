// Cálculos de devoluciones parciales (sin guardar nada).
import { redondear } from "./dinero";
import { subtotalItem } from "./venta";
import type { Devolucion, ItemVenta, Venta } from "./tipos";

// Unidades ya devueltas de un producto en una venta.
export function devuelto(v: Venta, productoId: string): number {
  return (v.devoluciones ?? []).reduce((s, d) => s + d.items.filter((i) => i.productoId === productoId).reduce((a, i) => a + i.cantidad, 0), 0);
}

// Lo que se cobró por unidad, con el descuento del ítem y su parte del descuento general.
export function netoUnitario(v: Venta, it: ItemVenta): number {
  const factor = v.subtotal > 0 ? v.total / v.subtotal : 0;
  return it.cantidad > 0 ? (subtotalItem(it) * factor) / it.cantidad : 0;
}

// Arma la devolución pedida, sin pasarse de lo que queda por devolver.
export function armarDevolucion(v: Venta, cantidades: Record<string, number>): Devolucion["items"] {
  const out: Devolucion["items"] = [];
  for (const it of v.items) {
    const queda = it.cantidad - devuelto(v, it.productoId);
    const c = Math.min(Math.max(Math.floor(cantidades[it.productoId] ?? 0), 0), queda);
    if (c > 0) out.push({ productoId: it.productoId, nombre: it.nombre, cantidad: c, monto: redondear(netoUnitario(v, it) * c), costo: redondear(it.costoUnit * c) });
  }
  return out;
}

export const totalDevuelto = (v: Venta) => redondear((v.devoluciones ?? []).reduce((s, d) => s + d.monto, 0));
export const quedaAlgo = (v: Venta) => v.items.some((it) => it.cantidad > devuelto(v, it.productoId));
