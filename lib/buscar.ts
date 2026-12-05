import { normalizar } from "./importar";
import type { Producto } from "./tipos";

// Devuelve productos cuyo texto contiene todas las palabras buscadas.
export function buscarProductos(productos: Producto[], consulta: string, limite = 8): Producto[] {
  const palabras = normalizar(consulta).split(" ").filter(Boolean);
  if (!palabras.length) return [];
  const res: { p: Producto; puntos: number }[] = [];
  for (const p of productos) {
    if (!p.activo) continue;
    const txt = normalizar(`${p.nombre} ${p.marca} ${p.variedad} ${p.departamento} ${p.codigo}`);
    if (palabras.every((w) => txt.includes(w))) {
      const puntos = (p.codigo === consulta.trim() ? 100 : 0) + (normalizar(p.nombre).startsWith(palabras[0]) ? 10 : 0);
      res.push({ p, puntos });
    }
  }
  return res.sort((a, b) => b.puntos - a.puntos || a.p.nombre.localeCompare(b.p.nombre)).slice(0, limite).map((r) => r.p);
}

// "3*7790..." o "3x santa" vende 3 unidades.
export function separarCantidad(texto: string): { cantidad: number; resto: string } {
  const m = /^\s*(\d{1,3})\s*[*xX]\s*(.+)$/.exec(texto);
  if (m && Number(m[1]) > 0) return { cantidad: Number(m[1]), resto: m[2] };
  return { cantidad: 1, resto: texto };
}
