// Redondeo a centavos y formato en pesos argentinos.

export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const formato = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function pesos(n: number): string {
  return formato.format(redondear(n));
}

// Lee números escritos a la argentina ("1.234,50") o con punto decimal ("1234.5").
export function leerNumero(texto: unknown): number {
  if (typeof texto === "number") return Number.isFinite(texto) ? texto : 0;
  if (texto == null) return 0;
  let s = String(texto).trim().replace(/[$\s]/g, "");
  if (!s) return 0;
  const tieneComa = s.includes(",");
  const tienePunto = s.includes(".");
  if (tieneComa && tienePunto) {
    // El último separador es el decimal.
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (tieneComa) {
    s = s.replace(",", ".");
  } else if (tienePunto && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "12.500" se lee como doce mil quinientos.
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
