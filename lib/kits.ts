import { normalizar } from "./importar";
import { leerNumero, redondear } from "./dinero";
import type { Producto } from "./tipos";

export const esKit = (p: Producto) => !!p.componentes?.length;

// Costo del kit = suma del costo de sus componentes.
export function costoKit(p: Producto, porId: Map<string, Producto>): number {
  if (!esKit(p)) return p.costo;
  return redondear(p.componentes!.reduce((s, c) => s + (porId.get(c.productoId)?.costo ?? 0) * c.cantidad, 0));
}

// Cuántos kits se pueden armar con el stock de los componentes.
export function stockKit(p: Producto, porId: Map<string, Producto>): number {
  if (!esKit(p)) return p.stock;
  return Math.max(0, Math.min(...p.componentes!.map((c) => Math.floor((porId.get(c.productoId)?.stock ?? 0) / c.cantidad))));
}

// Cuánto stock mueve cada producto real al vender `cantidad` de `p`.
export function movimientosStock(p: Producto | undefined, productoId: string, cantidad: number): [string, number][] {
  if (p && esKit(p)) return p.componentes!.map((c) => [c.productoId, c.cantidad * cantidad]);
  return [[productoId, cantidad]];
}

export type KitLeido = { fila: number; nombre: string; codigo: string; precio: number; componentes: { ref: string; cantidad: number }[] };

// Lee la hoja "Kits y promos" de la planilla de carga.
export function leerKits(filas: unknown[][]): KitLeido[] {
  const enc = filas.findIndex((f) => normalizar(f?.[0]) === "nombre del kit");
  if (enc === -1) return [];
  const out: KitLeido[] = [];
  for (let i = enc + 1; i < filas.length; i++) {
    const f = filas[i] ?? [];
    const nombre = String(f[0] ?? "").trim();
    if (!nombre || normalizar(nombre).startsWith("ejemplo")) continue;
    const componentes: KitLeido["componentes"] = [];
    for (let c = 3; c < 11; c += 2) {
      const ref = String(f[c] ?? "").trim();
      if (ref) componentes.push({ ref, cantidad: leerNumero(f[c + 1]) || 1 });
    }
    if (!componentes.length) continue;
    out.push({ fila: i + 1, nombre, codigo: String(f[1] ?? "").trim(), precio: redondear(leerNumero(f[2])), componentes });
  }
  return out;
}

// Busca un producto por código exacto o por nombre (sin acentos ni mayúsculas).
export function resolverProducto(ref: string, productos: Producto[]): Producto | undefined {
  const r = ref.trim();
  const n = normalizar(r);
  return productos.find((p) => p.codigo === r) ?? productos.find((p) => normalizar(p.nombre) === n)
    ?? (() => { const c = productos.filter((p) => normalizar(p.nombre).includes(n)); return c.length === 1 ? c[0] : undefined; })();
}
