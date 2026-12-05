import { describe, expect, it } from "vitest";
import { calcularTotales, calcularCobro, agregarItem, montoDescuento } from "../lib/venta";
import { leerNumero } from "../lib/dinero";
import { codigoInterno, esEan13Valido, siguienteCodigoInterno } from "../lib/codigos";
import { convertirFilas, detectarEncabezado, leerCsv, separarNombre } from "../lib/importar";
import { buscarProductos, separarCantidad } from "../lib/buscar";
import type { ItemVenta, Producto } from "../lib/tipos";

const item = (o: Partial<ItemVenta> = {}): ItemVenta => ({ productoId: "a", codigo: "1", nombre: "Vino", cantidad: 1, precioUnit: 1000, costoUnit: 600, descuento: null, ...o });

describe("totales", () => {
  it("aplica descuento por ítem y general", () => {
    const t = calcularTotales([item({ cantidad: 2, descuento: { tipo: "%", valor: 10 } }), item({ productoId: "b", precioUnit: 500 })], { tipo: "$", valor: 300 });
    expect(t.bruto).toBe(2500);
    expect(t.subtotal).toBe(2300);
    expect(t.total).toBe(2000);
    expect(t.descuentoTotal).toBe(500);
    expect(t.ganancia).toBe(2000 - 1800);
  });
  it("el descuento no supera el importe", () => {
    expect(montoDescuento(1000, { tipo: "$", valor: 5000 })).toBe(1000);
    expect(montoDescuento(1000, { tipo: "%", valor: 150 })).toBe(1000);
  });
  it("agregar el mismo producto suma cantidad", () => {
    expect(agregarItem([item()], item({ cantidad: 2 }))[0].cantidad).toBe(3);
  });
});

describe("cobro", () => {
  it("vuelto en efectivo", () => {
    expect(calcularCobro(5200, [{ medio: "efectivo", monto: 10000 }])).toMatchObject({ vuelto: 4800, valido: true });
  });
  it("mixto exacto", () => {
    expect(calcularCobro(5200, [{ medio: "efectivo", monto: 2000 }, { medio: "payway_debito", monto: 3200 }]).valido).toBe(true);
  });
  it("falta plata", () => {
    expect(calcularCobro(5200, [{ medio: "efectivo", monto: 2000 }])).toMatchObject({ falta: 3200, valido: false });
  });
  it("no da vuelto de una tarjeta", () => {
    expect(calcularCobro(5200, [{ medio: "mp_tarjeta", monto: 6000 }]).valido).toBe(false);
  });
});

describe("números", () => {
  it.each([["1.234,50", 1234.5], ["1234.5", 1234.5], ["12.500", 12500], ["$ 5.200", 5200], ["", 0], [99, 99], ["1,234.5", 1234.5]])("%s", (a, b) => {
    expect(leerNumero(a)).toBe(b);
  });
});

describe("códigos internos", () => {
  it("genera EAN-13 válidos con prefijo 20", () => {
    expect(codigoInterno(1)).toMatch(/^20\d{11}$/);
    expect(esEan13Valido(codigoInterno(1))).toBe(true);
    expect(esEan13Valido("7790240000016")).toBe(esEan13Valido("7790240000016"));
    expect(siguienteCodigoInterno(["7790001", codigoInterno(41)])).toBe(codigoInterno(42));
  });
});

describe("importación", () => {
  const filas = [
    ["Listado de productos"],
    [],
    ["Código", "Descripción", "P. Costo", "P. Venta", "Departamento", "Existencia", "Inv. Mínimo"],
    ["7790240000016", "Santa Julia Malbec 750", "3.200,00", "5.200,00", "VINOS", 12, 2],
    [7.79024e12, "Alamos Cabernet Sauvignon", 6500, 10500, "VINOS", 3, 1],
    ["7790240000016", "Repetido", 1, 2, "VINOS", 1, 0],
    ["", "Fernet", 9800, 14500, "", 5, 0],
    ["", "", "", "", "", "", ""],
  ];
  it("encuentra los títulos de Eleventa", () => {
    const d = detectarEncabezado(filas)!;
    expect(d.fila).toBe(2);
    expect(d.mapeo).toMatchObject({ codigo: 0, nombre: 1, costo: 2, precio: 3, departamento: 4, stock: 5, stockMinimo: 6 });
  });
  it("convierte filas", () => {
    const d = detectarEncabezado(filas)!;
    const r = convertirFilas(filas, d.fila, d.mapeo);
    expect(r.filas).toHaveLength(4);
    expect(r.filas[0]).toMatchObject({ codigo: "7790240000016", costo: 3200, precio: 5200, marca: "Santa Julia", variedad: "Malbec", stock: 12 });
    expect(r.filas[1]).toMatchObject({ codigo: "7790240000000", marca: "Alamos", variedad: "Cabernet Sauvignon" });
    expect(r.filas[2].codigo).toBe("");
    expect(r.filas[3].departamento).toBe("Sin departamento");
    expect(r.avisos.some((a) => a.includes("ya estaba"))).toBe(true);
  });
  it("lee la planilla de carga con marca, variedad y stock contado", () => {
    const p = [
      ["Fila Eleventa", "Descripción en Eleventa", "Código de barras", "Marca", "Variedad", "Tamaño", "Departamento", "Costo", "Precio venta", "Stock Eleventa", "Stock contado"],
      [5, "SANTA JULIA VARIOS", "7790240000023", "Santa Julia", "Cabernet Sauvignon", "750ml", "Vinos tintos", 3200, 5200, 30, 7],
    ];
    const d = detectarEncabezado(p)!;
    const r = convertirFilas(p, d.fila, d.mapeo);
    expect(r.filas[0]).toMatchObject({ nombre: "Santa Julia Cabernet Sauvignon 750ml", marca: "Santa Julia", variedad: "Cabernet Sauvignon", tamano: "750ml", stock: 7, codigo: "7790240000023" });
  });
  it("separa marca y variedad", () => {
    expect(separarNombre("Trumpeter Pinot Noir 750")).toEqual({ marca: "Trumpeter", variedad: "Pinot Noir" });
    expect(separarNombre("Fernet Branca")).toEqual({ marca: "", variedad: "" });
  });
  it("lee CSV con punto y coma", () => {
    expect(leerCsv('Código;Descripción\n1;"Vino ""tinto"""\n')).toEqual([["Código", "Descripción"], ["1", 'Vino "tinto"']]);
  });
});

describe("búsqueda", () => {
  const p = (nombre: string, codigo: string): Producto => ({ id: codigo, codigo, nombre, marca: "", variedad: "", tamano: "", departamento: "Vinos", costo: 1, precio: 2, stock: 1, stockMinimo: 0, activo: true, actualizado: "" });
  const lista = [p("Santa Julia Malbec", "1"), p("Santa Julia Chardonnay", "2"), p("Alamos Malbec", "3")];
  it("busca por palabras sin importar el orden ni acentos", () => {
    expect(buscarProductos(lista, "malbec santa").map((x) => x.codigo)).toEqual(["1"]);
    expect(buscarProductos(lista, "MALBEC")).toHaveLength(2);
  });
  it("cantidad con asterisco", () => {
    expect(separarCantidad("3*7790")).toEqual({ cantidad: 3, resto: "7790" });
    expect(separarCantidad("santa")).toEqual({ cantidad: 1, resto: "santa" });
  });
});

describe("planilla de carga", () => {
  it("descarta BORRAR y filas extra vacías, avisa stock sin contar", () => {
    const p = [
      ["Nº", "Producto en Eleventa", "Código en Eleventa", "Revisar", "Código de barras", "Marca", "Variedad", "Tamaño", "Departamento", "Costo", "Precio venta", "Stock en Eleventa", "Stock contado", "Notas"],
      [1, "Absurdo Chardonay/Malbec", "779", "Separar", "", "Absurdo", "Chardonnay", "750ml", "Vinos", 5500, 9900, 4, 2, ""],
      [1, "", "", "", "", "Absurdo", "Malbec", "750ml", "Vinos", 5500, 9900, "", "", ""],
      [2, "Alambrado Variedades", "", "", "", "", "", "750ml", "Vinos", 6000, 8500, "", "", ""],
      [3, "Viejo", "", "", "", "Viejo", "", "", "Vinos", 1, 2, "", "", "borrar"],
    ];
    const d = detectarEncabezado(p)!;
    expect(d.mapeo).toMatchObject({ codigo: 4, marca: 5, variedad: 6, stock: 12, costo: 9, precio: 10 });
    const r = convertirFilas(p, d.fila, d.mapeo);
    expect(r.filas.map((x) => x.nombre)).toEqual(["Absurdo Chardonnay 750ml", "Absurdo Malbec 750ml", "Alambrado Variedades"]);
    expect(r.descartadas).toBe(1);
    expect(r.avisos[0]).toContain("2 productos no tienen stock");
  });
});

import { leerKits, movimientosStock, resolverProducto, stockKit } from "../lib/kits";
describe("kits", () => {
  const prod = (id: string, nombre: string, codigo: string, stock: number, extra: Partial<Producto> = {}): Producto =>
    ({ id, codigo, nombre, marca: "", variedad: "", tamano: "", departamento: "", costo: 100, precio: 200, stock, stockMinimo: 0, activo: true, actualizado: "", ...extra });
  const fernet = prod("f", "Fernet Branca 750ml", "111", 5);
  const coca = prod("c", "Coca Cola 2.25L", "222", 2);
  const kit = prod("k", "Promo", "333", 0, { componentes: [{ productoId: "f", cantidad: 1 }, { productoId: "c", cantidad: 1 }] });
  const porId = new Map([fernet, coca, kit].map((p) => [p.id, p]));
  it("stock del kit = el componente que menos alcanza", () => expect(stockKit(kit, porId)).toBe(2));
  it("vender 2 kits mueve 2 de cada componente", () => expect(movimientosStock(kit, "k", 2)).toEqual([["f", 2], ["c", 2]]));
  it("lee la hoja de kits y saltea el ejemplo", () => {
    const k = leerKits([["titulo"], [], ["Nombre del kit", "Código", "Precio", "P1", "C1", "P2", "C2"], ["Ejemplo: x", "", 1, "a", 1], ["Fernet + Coca", "", "16.900", "111", 1, "coca cola 2.25l", ""]]);
    expect(k).toEqual([{ fila: 5, nombre: "Fernet + Coca", codigo: "", precio: 16900, componentes: [{ ref: "111", cantidad: 1 }, { ref: "coca cola 2.25l", cantidad: 1 }] }]);
    expect(resolverProducto("coca cola 2.25l", [fernet, coca])?.id).toBe("c");
    expect(resolverProducto("fernet", [fernet, coca])?.id).toBe("f");
  });
});
