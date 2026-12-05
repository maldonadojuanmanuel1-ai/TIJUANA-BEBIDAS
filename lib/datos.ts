"use client";
// Guardado de datos. En esta primera versión todo queda en el navegador
// (modo prueba). Más adelante se reemplaza por la base de datos en la nube
// (Supabase) sin cambiar las pantallas.
import { useSyncExternalStore } from "react";
import { siguienteCodigoInterno } from "./codigos";
import { calcularTotales } from "./venta";
import type { FilaImportada } from "./importar";
import { movimientosStock, resolverProducto, type KitLeido } from "./kits";
import type { Descuento, ItemVenta, Pago, Producto, Venta } from "./tipos";

type Estado = { productos: Producto[]; ventas: Venta[] };

const CLAVE = "vinoteca-pos-v1";
const VACIO: Estado = { productos: [], ventas: [] };
let estado: Estado = VACIO;
let cargado = false;
const oyentes = new Set<() => void>();

function cargar() {
  if (cargado || typeof window === "undefined") return;
  cargado = true;
  try {
    const raw = window.localStorage.getItem(CLAVE);
    if (raw) estado = { ...VACIO, ...JSON.parse(raw) };
  } catch {
    estado = VACIO;
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== CLAVE || !e.newValue) return;
    estado = { ...VACIO, ...JSON.parse(e.newValue) };
    oyentes.forEach((o) => o());
  });
}

function guardar(nuevo: Estado) {
  estado = nuevo;
  window.localStorage.setItem(CLAVE, JSON.stringify(estado));
  oyentes.forEach((o) => o());
}

function suscribir(o: () => void) {
  cargar();
  oyentes.add(o);
  return () => oyentes.delete(o);
}

export function useDatos(): Estado {
  return useSyncExternalStore(
    suscribir,
    () => (cargar(), estado),
    () => VACIO,
  );
}

const id = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const ahora = () => new Date().toISOString();

export function nuevoCodigoInterno(): string {
  cargar();
  return siguienteCodigoInterno(estado.productos.map((p) => p.codigo));
}

export function buscarPorCodigo(codigo: string): Producto | undefined {
  cargar();
  const c = codigo.trim();
  return estado.productos.find((p) => p.activo && p.codigo === c);
}

export type DatosProducto = Omit<Producto, "id" | "actualizado">;

export function guardarProducto(datos: DatosProducto, idExistente?: string): { ok: true; producto: Producto } | { ok: false; error: string } {
  cargar();
  const codigo = datos.codigo.trim();
  if (!datos.nombre.trim()) return { ok: false, error: "Falta el nombre del producto." };
  if (!codigo) return { ok: false, error: "Falta el código de barras." };
  const repetido = estado.productos.find((p) => p.codigo === codigo && p.id !== idExistente);
  if (repetido) return { ok: false, error: `El código ${codigo} ya lo usa "${repetido.nombre}".` };
  const producto: Producto = { ...datos, codigo, nombre: datos.nombre.trim(), id: idExistente ?? id(), actualizado: ahora() };
  const productos = idExistente
    ? estado.productos.map((p) => (p.id === idExistente ? producto : p))
    : [...estado.productos, producto];
  guardar({ ...estado, productos });
  return { ok: true, producto };
}

// Importa productos. Si el código ya existe, actualiza ese producto.
export function importarProductos(filas: FilaImportada[]): { nuevos: number; actualizados: number } {
  cargar();
  const productos = [...estado.productos];
  const porCodigo = new Map(productos.map((p, i) => [p.codigo, i]));
  let nuevos = 0;
  let actualizados = 0;
  for (const f of filas) {
    let codigo = f.codigo;
    if (!codigo) codigo = siguienteCodigoInterno(productos.map((p) => p.codigo));
    const base = {
      codigo,
      nombre: f.nombre,
      marca: f.marca,
      variedad: f.variedad,
      tamano: f.tamano,
      departamento: f.departamento,
      costo: f.costo,
      precio: f.precio,
      stock: f.stock,
      stockMinimo: f.stockMinimo,
      activo: true,
      actualizado: ahora(),
    };
    const i = porCodigo.get(codigo);
    if (i !== undefined) {
      productos[i] = { ...productos[i], ...base };
      actualizados++;
    } else {
      porCodigo.set(codigo, productos.length);
      productos.push({ ...base, id: id() });
      nuevos++;
    }
  }
  guardar({ ...estado, productos });
  return { nuevos, actualizados };
}

export function registrarVenta(items: ItemVenta[], descuentoGeneral: Descuento | null, pagos: Pago[], vuelto: number): Venta {
  cargar();
  const t = calcularTotales(items, descuentoGeneral);
  const venta: Venta = {
    id: id(),
    numero: (estado.ventas.at(-1)?.numero ?? 0) + 1,
    fecha: ahora(),
    items,
    descuentoGeneral,
    subtotal: t.subtotal,
    total: t.total,
    pagos: pagos.filter((p) => p.monto > 0),
    vuelto,
    anulada: false,
  };
  const productos = moverStock(items, -1);
  guardar({ productos, ventas: [...estado.ventas, venta] });
  return venta;
}

export function anularVenta(ventaId: string) {
  cargar();
  const venta = estado.ventas.find((v) => v.id === ventaId);
  if (!venta || venta.anulada) return;
  guardar({
    productos: moverStock(venta.items, +1),
    ventas: estado.ventas.map((v) => (v.id === ventaId ? { ...v, anulada: true } : v)),
  });
}

// Suma (+1) o resta (-1) stock por los ítems; los kits mueven sus componentes.
function moverStock(items: ItemVenta[], signo: 1 | -1): Producto[] {
  const porId = new Map(estado.productos.map((p) => [p.id, p]));
  const mov = new Map<string, number>();
  for (const it of items) {
    for (const [pid, cant] of movimientosStock(porId.get(it.productoId), it.productoId, it.cantidad)) {
      mov.set(pid, (mov.get(pid) ?? 0) + cant);
    }
  }
  return estado.productos.map((p) => (mov.has(p.id) ? { ...p, stock: p.stock + signo * mov.get(p.id)! } : p));
}

// Crea o actualiza kits. Devuelve avisos de componentes que no se encontraron.
export function importarKits(kits: KitLeido[]): { cargados: number; avisos: string[] } {
  cargar();
  const avisos: string[] = [];
  let productos = [...estado.productos];
  let cargados = 0;
  for (const k of kits) {
    const comps = k.componentes.map((c) => ({ c, p: resolverProducto(c.ref, productos.filter((x) => !x.componentes?.length)) }));
    const faltan = comps.filter((x) => !x.p);
    if (faltan.length) {
      avisos.push(`Kit "${k.nombre}": no encontré ${faltan.map((x) => `"${x.c.ref}"`).join(", ")}. Usá el código de barras o el nombre exacto.`);
      continue;
    }
    const existente = productos.find((p) => (k.codigo && p.codigo === k.codigo) || p.nombre === k.nombre);
    const codigo = k.codigo || existente?.codigo || siguienteCodigoInterno(productos.map((p) => p.codigo));
    const kit: Producto = {
      id: existente?.id ?? id(), codigo, nombre: k.nombre, marca: "", variedad: "", tamano: "", departamento: "Kits y promos",
      costo: 0, precio: k.precio, stock: 0, stockMinimo: 0, activo: true, actualizado: ahora(),
      componentes: comps.map((x) => ({ productoId: x.p!.id, cantidad: x.c.cantidad })),
    };
    productos = existente ? productos.map((p) => (p.id === existente.id ? kit : p)) : [...productos, kit];
    cargados++;
  }
  guardar({ ...estado, productos });
  return { cargados, avisos };
}

export function cargarEjemplos() {
  cargar();
  if (estado.productos.length) return;
  const ej: [string, string, string, string, number, number, number][] = [
    ["Santa Julia", "Malbec", "Vinos tintos", "7790240000016", 3200, 5200, 24],
    ["Santa Julia", "Cabernet Sauvignon", "Vinos tintos", "7790240000023", 3200, 5200, 12],
    ["Santa Julia", "Chardonnay", "Vinos blancos", "7790240000030", 3100, 5000, 10],
    ["Santa Julia", "Rosé", "Vinos rosados", "7790240000047", 3100, 5000, 6],
    ["Alamos", "Malbec", "Vinos tintos", "7794450000011", 6500, 10500, 18],
    ["Rutini", "Cabernet Malbec", "Vinos tintos", "7790480000019", 19000, 29900, 5],
    ["Chandon", "Extra Brut", "Espumantes", "7790950000012", 11000, 17500, 9],
    ["Fernet Branca", "", "Aperitivos", "7790290000017", 9800, 14500, 15],
    ["Coca Cola", "", "Bebidas sin alcohol", "7790895000997", 2100, 3500, 20],
  ];
  const productos: Producto[] = ej.map(([marca, variedad, departamento, codigo, costo, precio, stock]) => ({
    id: id(),
    codigo,
    nombre: `${marca} ${variedad} ${marca === "Coca Cola" ? "2.25L" : "750ml"}`.replace("  ", " "),
    marca,
    variedad,
    tamano: marca === "Coca Cola" ? "2.25L" : "750ml",
    departamento,
    costo,
    precio,
    stock,
    stockMinimo: 3,
    activo: true,
    actualizado: ahora(),
  }));
  const fernet = productos.find((p) => p.marca === "Fernet Branca")!;
  const coca = productos.find((p) => p.marca === "Coca Cola")!;
  productos.push({ ...fernet, id: id(), codigo: siguienteCodigoInterno(productos.map((p) => p.codigo)), nombre: "Promo Fernet + Coca",
    marca: "", variedad: "", tamano: "", departamento: "Kits y promos", costo: 0, precio: 16900, stock: 0, stockMinimo: 0,
    componentes: [{ productoId: fernet.id, cantidad: 1 }, { productoId: coca.id, cantidad: 1 }] });
  guardar({ ...estado, productos });
}
