import { describe, expect, it } from "vitest";
import { porMedioDePago, resumenTurno, saldoCliente } from "../lib/caja";
import { armarDevolucion } from "../lib/devoluciones";
import { filtrarLineas, indicadores, indicadoresInventario, lineasDeVentas, variacion, VARIOS } from "../lib/reportes";
import type { MovimientoCaja, Producto, Venta } from "../lib/tipos";

const prod = (o: Partial<Producto>): Producto => ({ id: "p", codigo: "1", nombre: "Vino", marca: "", variedad: "", tamano: "", departamento: "Vinos tintos", costo: 600, precio: 1000, stock: 10, stockMinimo: 2, activo: true, actualizado: "", ...o });
const venta = (o: Partial<Venta>): Venta => ({
  id: Math.random().toString(), numero: 1, fecha: "2026-12-10T15:00:00.000Z",
  items: [{ productoId: "p", codigo: "1", nombre: "Vino", cantidad: 2, precioUnit: 1000, costoUnit: 600, descuento: null }],
  descuentoGeneral: null, subtotal: 2000, total: 2000, pagos: [{ medio: "efectivo", monto: 2000 }], vuelto: 0, anulada: false, ...o,
});

describe("corte de caja", () => {
  it("efectivo esperado = fondo + efectivo neto + entradas − salidas", () => {
    const ventas = [
      venta({ pagos: [{ medio: "efectivo", monto: 5000 }], vuelto: 3000 }),
      venta({ pagos: [{ medio: "payway_debito", monto: 2000 }] }),
      venta({ anulada: true }),
      venta({ fecha: "2026-12-01T10:00:00.000Z" }), // de otro turno
    ];
    const caja: MovimientoCaja[] = [
      { id: "1", fecha: "2026-12-10T16:00:00.000Z", tipo: "entrada", monto: 1000, concepto: "cambio" },
      { id: "2", fecha: "2026-12-10T17:00:00.000Z", tipo: "salida", monto: 500, concepto: "proveedor" },
    ];
    const r = resumenTurno(ventas, caja, "2026-12-10T00:00:00.000Z", "2026-12-11T00:00:00.000Z", 10000);
    expect(r.total).toBe(4000);
    expect(r.cantidad).toBe(2);
    expect(r.porMedio).toEqual({ efectivo: 2000, payway_debito: 2000 });
    expect(r.efectivoEsperado).toBe(10000 + 2000 + 1000 - 500);
    expect(r.ganancia).toBe(4000 - 2400);
  });
  it("pago mixto suma en cada medio", () => {
    expect(porMedioDePago([venta({ pagos: [{ medio: "efectivo", monto: 500 }, { medio: "mp_qr", monto: 1500 }] })])).toEqual({ efectivo: 500, mp_qr: 1500 });
  });
});

describe("reportes", () => {
  const productos = [prod({}), prod({ id: "q", departamento: "Espumantes", costo: 1000, precio: 2000, stock: 5 })];
  const porId = new Map(productos.map((p) => [p.id, p]));
  it("reparte el descuento general entre las líneas", () => {
    const v = venta({
      items: [
        { productoId: "p", codigo: "1", nombre: "Vino", cantidad: 1, precioUnit: 1000, costoUnit: 600, descuento: null },
        { productoId: "q", codigo: "2", nombre: "Espumante", cantidad: 1, precioUnit: 3000, costoUnit: 1000, descuento: null },
        { productoId: "comun-1", codigo: "", nombre: "Hielo", cantidad: 1, precioUnit: 0, costoUnit: 0, descuento: null },
      ],
      subtotal: 4000, total: 3600, descuentoGeneral: { tipo: "%", valor: 10 },
    });
    const l = lineasDeVentas([v], porId);
    expect(l.map((x) => x.neto)).toEqual([900, 2700, 0]);
    expect(l[2].departamento).toBe(VARIOS);
    const k = indicadores(l, 1);
    expect(k.total).toBe(3600);
    expect(k.ventas).toBe(1);
    expect(k.descuentos).toBe(400);
    expect(k.margen).toBeCloseTo((3600 - 1600) / 3600);
  });
  it("filtra por departamento y medio", () => {
    const l = lineasDeVentas([venta({}), venta({ items: [{ productoId: "q", codigo: "2", nombre: "E", cantidad: 1, precioUnit: 2000, costoUnit: 1000, descuento: null }], pagos: [{ medio: "mp_qr", monto: 2000 }] })], porId);
    const f = { desde: new Date("2026-12-01"), hasta: new Date("2026-12-31"), departamento: "", medio: "" as const };
    expect(filtrarLineas(l, { ...f, departamento: "Espumantes" })).toHaveLength(1);
    expect(filtrarLineas(l, { ...f, medio: "mp_qr" })[0].productoId).toBe("q");
  });
  it("índices de inventario", () => {
    const l = lineasDeVentas([venta({})], porId); // 2 vinos en 10 días
    const inv = indicadoresInventario(productos, l, 10);
    expect(inv.valorCosto).toBe(10 * 600 + 5 * 1000);
    expect(inv.sinVentas.map((f) => f.producto.id)).toEqual(["q"]);
    // costo vendido por día = 120; stock al costo 11000 → ~92 días
    expect(Math.round(inv.diasInventario)).toBe(92);
    expect(variacion(120, 100)).toBeCloseTo(0.2);
    expect(variacion(5, 0)).toBeNull();
  });
});

describe("devoluciones parciales", () => {
  const productos = [prod({})];
  const porId = new Map(productos.map((p) => [p.id, p]));
  const conDev = (o: Partial<Venta> = {}) => {
    const v = venta({ subtotal: 2000, total: 1800, descuentoGeneral: { tipo: "%", valor: 10 }, pagos: [{ medio: "efectivo", monto: 1800 }], ...o });
    const items = armarDevolucion(v, { p: 1 });
    return { ...v, devoluciones: [{ id: "d", fecha: "2026-12-10T18:00:00.000Z", items, monto: items[0].monto, medio: o.pagos?.[0].medio ?? "efectivo", nota: "" }] } as Venta;
  };
  it("devuelve lo cobrado por unidad, con su descuento, y no más de lo vendido", () => {
    const v = venta({ subtotal: 2000, total: 1800 });
    expect(armarDevolucion(v, { p: 1 })).toEqual([{ productoId: "p", nombre: "Vino", cantidad: 1, monto: 900, costo: 600 }]);
    expect(armarDevolucion(conDev(), { p: 5 })[0].cantidad).toBe(1);
  });
  it("descuenta de reportes, corte y cuenta del cliente", () => {
    const v = conDev();
    const l = lineasDeVentas([v], porId);
    expect(l[0].cantidad).toBe(1);
    expect(l[0].neto).toBe(900);
    const r = resumenTurno([v], [], "2026-12-10T00:00:00.000Z", "2026-12-11T00:00:00.000Z", 0);
    expect(r.neto).toBe(900);
    expect(r.efectivoEsperado).toBe(1800 - 900);
    expect(r.ganancia).toBe(900 - 600);
    const fiada = conDev({ clienteId: "c", pagos: [{ medio: "credito", monto: 1800 }] });
    expect(saldoCliente("c", [fiada], [], { saldoInicial: 500 } as never)).toBe(500 + 1800 - 900);
  });
});
