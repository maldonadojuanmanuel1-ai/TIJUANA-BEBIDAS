// Convierte una planilla (filas y columnas) exportada de Eleventa en productos.
import { leerNumero, redondear } from "./dinero";

export type Campo = "codigo" | "nombre" | "marca" | "variedad" | "tamano" | "costo" | "precio" | "departamento" | "stock" | "stockMinimo";

export const CAMPOS: { id: Campo; nombre: string; obligatorio: boolean }[] = [
  { id: "codigo", nombre: "Código", obligatorio: false },
  { id: "nombre", nombre: "Descripción", obligatorio: true },
  { id: "marca", nombre: "Marca", obligatorio: false },
  { id: "variedad", nombre: "Variedad", obligatorio: false },
  { id: "tamano", nombre: "Tamaño", obligatorio: false },
  { id: "costo", nombre: "Precio de costo", obligatorio: false },
  { id: "precio", nombre: "Precio de venta", obligatorio: true },
  { id: "departamento", nombre: "Departamento", obligatorio: false },
  { id: "stock", nombre: "Existencia", obligatorio: false },
  { id: "stockMinimo", nombre: "Inventario mínimo", obligatorio: false },
];

// Nombres de columna que usa Eleventa (y variantes comunes).
const SINONIMOS: Record<Campo, string[]> = {
  codigo: ["codigo", "codigo de barras", "cod", "clave", "sku"],
  nombre: ["descripcion", "producto", "nombre", "articulo"],
  marca: ["marca", "bodega"],
  variedad: ["variedad", "varietal", "cepa"],
  tamano: ["tamano", "presentacion", "medida", "volumen"],
  costo: ["precio costo", "p costo", "costo", "precio de costo", "pcosto"],
  precio: ["precio venta", "p venta", "precio de venta", "precio", "pventa", "venta"],
  departamento: ["departamento", "depto", "categoria", "rubro", "familia"],
  stock: ["stock contado", "existencia", "existencias", "stock", "inventario", "cantidad"],
  stockMinimo: ["inv minimo", "inventario minimo", "minimo", "stock minimo", "inv min"],
};

export function normalizar(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Mapeo = Partial<Record<Campo, number>>;

function mapearFila(fila: unknown[]): Mapeo {
  const mapeo: Mapeo = {};
  const usadas = new Set<number>();
  // Primero coincidencias exactas, después parciales.
  for (const exacta of [true, false]) {
    for (const campo of Object.keys(SINONIMOS) as Campo[]) {
      if (mapeo[campo] !== undefined) continue;
      for (let i = 0; i < fila.length; i++) {
        if (usadas.has(i)) continue;
        const h = normalizar(fila[i]);
        if (!h) continue;
        const ok = SINONIMOS[campo].some((s) => (exacta ? h === s : h.startsWith(s + " ") || h === s));
        if (ok) {
          mapeo[campo] = i;
          usadas.add(i);
          break;
        }
      }
    }
  }
  return mapeo;
}

// Busca la fila de títulos dentro de las primeras filas.
export function detectarEncabezado(filas: unknown[][]): { fila: number; mapeo: Mapeo } | null {
  let mejor: { fila: number; mapeo: Mapeo; puntos: number } | null = null;
  for (let f = 0; f < Math.min(filas.length, 15); f++) {
    const mapeo = mapearFila(filas[f] ?? []);
    const puntos = Object.keys(mapeo).length;
    if (mapeo.nombre !== undefined && puntos >= 2 && (!mejor || puntos > mejor.puntos)) {
      mejor = { fila: f, mapeo, puntos };
    }
  }
  return mejor ? { fila: mejor.fila, mapeo: mejor.mapeo } : null;
}

const VARIEDADES = [
  "Cabernet Sauvignon", "Cabernet Franc", "Sauvignon Blanc", "Pinot Noir", "Pinot Grigio",
  "Petit Verdot", "Chenin Blanc", "Blanc de Blancs", "Extra Brut", "Nature", "Brut Rosé",
  "Malbec", "Merlot", "Syrah", "Shiraz", "Bonarda", "Tannat", "Torrontés", "Torrontes",
  "Chardonnay", "Viognier", "Sémillon", "Semillon", "Tempranillo", "Sangiovese",
  "Criolla", "Garnacha", "Ancellotta", "Rosado", "Rosé", "Blend", "Dulce", "Brut", "Demi Sec",
];

// Intenta separar marca y variedad del nombre. Siempre se puede corregir a mano.
export function separarNombre(nombre: string): { marca: string; variedad: string } {
  const n = normalizar(nombre);
  for (const v of VARIEDADES) {
    const nv = normalizar(v);
    const re = new RegExp(`(^| )${nv}( |$)`);
    const m = re.exec(n);
    if (m) {
      const pos = m.index + m[1].length;
      // Ubica la misma posición en el texto original (misma cantidad de palabras).
      const palabrasAntes = n.slice(0, pos).trim().split(" ").filter(Boolean).length;
      const marca = nombre.trim().split(/\s+/).slice(0, palabrasAntes).join(" ");
      return { marca, variedad: v.replace("Torrontes", "Torrontés").replace("Semillon", "Sémillon") };
    }
  }
  return { marca: "", variedad: "" };
}

export type FilaImportada = {
  fila: number; // número de fila en el Excel (desde 1)
  codigo: string;
  nombre: string;
  marca: string;
  variedad: string;
  tamano: string;
  departamento: string;
  costo: number;
  precio: number;
  stock: number;
  stockMinimo: number;
};

export type ResultadoImportacion = {
  filas: FilaImportada[];
  avisos: string[];
  descartadas: number;
};

function texto(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  return String(v).trim();
}

export function convertirFilas(filas: unknown[][], encabezado: number, mapeo: Mapeo): ResultadoImportacion {
  const out: FilaImportada[] = [];
  const avisos: string[] = [];
  let descartadas = 0;
  const vistos = new Map<string, number>();
  const celda = (fila: unknown[], c: Campo) => (mapeo[c] === undefined ? undefined : fila[mapeo[c]!]);

  let sinContar = 0;
  for (let f = encabezado + 1; f < filas.length; f++) {
    const fila = filas[f] ?? [];
    // En la planilla de carga, "BORRAR" en cualquier celda descarta la fila.
    if (fila.some((c) => normalizar(c) === "borrar")) { descartadas++; continue; }
    const marcaCol = texto(celda(fila, "marca"));
    const variedadCol = texto(celda(fila, "variedad"));
    const tamano = texto(celda(fila, "tamano"));
    // Si la planilla trae marca, el nombre se arma con marca + variedad + tamaño.
    const nombre = marcaCol
      ? [marcaCol, variedadCol, tamano].filter(Boolean).join(" ")
      : texto(celda(fila, "nombre"));
    if (!nombre) continue;
    if (mapeo.stock !== undefined && !texto(celda(fila, "stock"))) sinContar++;
    let codigo = texto(celda(fila, "codigo")).replace(/\s+/g, "");
    // Excel a veces guarda códigos largos como 7.79E+12.
    if (/e\+/i.test(codigo)) {
      const n = Number(codigo);
      if (Number.isFinite(n)) codigo = n.toFixed(0);
    }
    if (codigo) {
      const previo = vistos.get(codigo);
      if (previo !== undefined) {
        avisos.push(`Fila ${f + 1}: el código ${codigo} ya estaba en la fila ${previo}. Se le asignará un código interno nuevo.`);
        codigo = "";
      } else vistos.set(codigo, f + 1);
    }
    const precio = redondear(leerNumero(celda(fila, "precio")));
    if (!(precio > 0)) avisos.push(`Fila ${f + 1}: "${nombre}" no tiene precio de venta.`);
    const sep = separarNombre(nombre);
    const marca = marcaCol || sep.marca;
    const variedad = marcaCol ? variedadCol : sep.variedad;
    out.push({
      fila: f + 1,
      codigo,
      nombre,
      marca,
      variedad,
      tamano,
      departamento: texto(celda(fila, "departamento")) || "Sin departamento",
      costo: redondear(leerNumero(celda(fila, "costo"))),
      precio,
      stock: leerNumero(celda(fila, "stock")),
      stockMinimo: leerNumero(celda(fila, "stockMinimo")),
    });
  }
  if (sinContar) avisos.unshift(`${sinContar} productos no tienen stock cargado: entran con stock 0.`);
  return { filas: out, avisos, descartadas };
}

// Lee CSV simple (separado por ; o ,), con comillas.
export function leerCsv(textoCsv: string): string[][] {
  const primera = textoCsv.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  for (let i = 0; i < textoCsv.length; i++) {
    const ch = textoCsv[i];
    if (comillas) {
      if (ch === '"' && textoCsv[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) { fila.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && textoCsv[i + 1] === "\n") i++;
      fila.push(campo); filas.push(fila); fila = []; campo = "";
    } else campo += ch;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}
