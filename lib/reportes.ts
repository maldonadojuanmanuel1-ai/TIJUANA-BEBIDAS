// Cálculos del tablero (Reportes). Todo sale de las ventas y del inventario,
// sin guardar nada, para poder filtrar y comparar períodos al instante.
import { redondear } from "./dinero";
import { devuelto, netoUnitario } from "./devoluciones";
import { costoKit, esKit } from "./kits";
import type { MedioPago, Producto, Venta } from "./tipos";

export const VARIOS = "Varios (artículo común)";

export type Filtro = { desde: Date; hasta: Date; departamento: string; medio: MedioPago | "" };

// Una línea vendida, con su parte del descuento general ya repartida.
export type Linea = {
  venta: Venta;
  fecha: Date;
  productoId: string;
  nombre: string;
  departamento: string;
  cantidad: number;
  neto: number; // lo que se cobró por esta línea
  costo: number;
  descuento: number; // por ítem + parte del general
};

export function lineasDeVentas(ventas: Venta[], porId: Map<string, Producto>): Linea[] {
  const out: Linea[] = [];
  for (const v of ventas) {
    if (v.anulada) continue;
    for (const it of v.items) {
      // Lo devuelto se descuenta de la venta original.
      const cantidad = it.cantidad - devuelto(v, it.productoId);
      if (cantidad <= 0) continue;
      const neto = netoUnitario(v, it) * cantidad;
      const p = porId.get(it.productoId);
      out.push({
        venta: v,
        fecha: new Date(v.fecha),
        productoId: it.productoId,
        nombre: it.nombre,
        departamento: p ? p.departamento || "Sin departamento" : VARIOS,
        cantidad,
        neto,
        costo: it.costoUnit * cantidad,
        descuento: it.precioUnit * cantidad - neto,
      });
    }
  }
  return out;
}

export function filtrarLineas(lineas: Linea[], f: Filtro): Linea[] {
  return lineas.filter((l) =>
    l.fecha >= f.desde && l.fecha < f.hasta &&
    (!f.departamento || l.departamento === f.departamento) &&
    (!f.medio || l.venta.pagos.some((p) => p.medio === f.medio)));
}

export function indicadores(lineas: Linea[], dias: number) {
  const ventas = new Set(lineas.map((l) => l.venta.id)).size;
  const total = lineas.reduce((s, l) => s + l.neto, 0);
  const costo = lineas.reduce((s, l) => s + l.costo, 0);
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);
  const descuentos = lineas.reduce((s, l) => s + l.descuento, 0);
  return {
    total: redondear(total),
    ventas,
    ticketPromedio: ventas ? redondear(total / ventas) : 0,
    unidadesPorTicket: ventas ? unidades / ventas : 0,
    unidades,
    ganancia: redondear(total - costo),
    margen: total > 0 ? (total - costo) / total : 0, // sobre el precio de venta
    markup: costo > 0 ? (total - costo) / costo : 0, // sobre el costo
    descuentos: redondear(descuentos),
    descuentoPct: total + descuentos > 0 ? descuentos / (total + descuentos) : 0,
    costoVendido: redondear(costo),
    ventaDiaria: dias > 0 ? redondear(total / dias) : 0,
  };
}

// Variación contra el período anterior (null si no hay base para comparar).
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return null;
  return (actual - anterior) / Math.abs(anterior);
}

export function agrupar<K extends string>(lineas: Linea[], clave: (l: Linea) => K) {
  const m = new Map<K, { clave: K; total: number; costo: number; unidades: number; ventas: Set<string> }>();
  for (const l of lineas) {
    const k = clave(l);
    const g = m.get(k) ?? { clave: k, total: 0, costo: 0, unidades: 0, ventas: new Set<string>() };
    g.total += l.neto; g.costo += l.costo; g.unidades += l.cantidad; g.ventas.add(l.venta.id);
    m.set(k, g);
  }
  return [...m.values()].map((g) => ({
    clave: g.clave, total: redondear(g.total), ganancia: redondear(g.total - g.costo), unidades: g.unidades, ventas: g.ventas.size,
    margen: g.total > 0 ? (g.total - g.costo) / g.total : 0,
  }));
}

// Indicadores de inventario cruzados con las ventas del período.
export function indicadoresInventario(productos: Producto[], lineas: Linea[], dias: number) {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const fisicos = productos.filter((p) => p.activo && !esKit(p));
  const valorCosto = fisicos.reduce((s, p) => s + Math.max(p.stock, 0) * p.costo, 0);
  const valorVenta = fisicos.reduce((s, p) => s + Math.max(p.stock, 0) * p.precio, 0);
  // Unidades vendidas por producto físico (los kits se abren en sus componentes).
  const vendidas = new Map<string, number>();
  for (const l of lineas) {
    const p = porId.get(l.productoId);
    if (p && esKit(p)) for (const c of p.componentes!) vendidas.set(c.productoId, (vendidas.get(c.productoId) ?? 0) + c.cantidad * l.cantidad);
    else vendidas.set(l.productoId, (vendidas.get(l.productoId) ?? 0) + l.cantidad);
  }
  const costoVendidoDiario = dias > 0 ? lineas.reduce((s, l) => s + l.costo, 0) / dias : 0;
  const filas = fisicos.map((p) => {
    const u = vendidas.get(p.id) ?? 0;
    const porDia = dias > 0 ? u / dias : 0;
    return { producto: p, vendidas: u, cobertura: porDia > 0 ? Math.max(p.stock, 0) / porDia : Infinity };
  });
  return {
    valorCosto: redondear(valorCosto),
    valorVenta: redondear(valorVenta),
    gananciaPotencial: redondear(valorVenta - valorCosto),
    // Días que dura el stock al ritmo de venta del período.
    diasInventario: costoVendidoDiario > 0 ? valorCosto / costoVendidoDiario : Infinity,
    // Veces que el stock "da la vuelta" en un año a este ritmo.
    rotacionAnual: valorCosto > 0 ? (costoVendidoDiario * 365) / valorCosto : 0,
    sinVentas: filas.filter((f) => f.vendidas === 0 && f.producto.stock > 0).sort((a, b) => b.producto.stock * b.producto.costo - a.producto.stock * a.producto.costo),
    porAgotarse: filas.filter((f) => f.vendidas > 0 && f.cobertura < 14).sort((a, b) => a.cobertura - b.cobertura),
    bajoMinimo: fisicos.filter((p) => p.stock <= p.stockMinimo),
    costoKit: (p: Producto) => costoKit(p, porId),
  };
}

// Fechas: inicio del día local y rangos rápidos.
export const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const sumarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const claveDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const diasEntre = (a: Date, b: Date) => Math.max(1, Math.round((inicioDia(b).getTime() - inicioDia(a).getTime()) / 864e5));
