// Lee la primera hoja de un .xlsx (o un .csv) y la devuelve como filas de celdas.
import { leerCsv } from "./importar";

function valorCelda(v: unknown): unknown {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("result" in o) return valorCelda(o.result);
    if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    if ("text" in o) return o.text;
    return "";
  }
  return v;
}

export type Archivo = { filas: unknown[][]; kits: unknown[][] };

export async function leerArchivo(archivo: File): Promise<Archivo> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith(".csv") || nombre.endsWith(".txt")) {
    const buf = await archivo.arrayBuffer();
    let txt = new TextDecoder("utf-8").decode(buf);
    if (txt.includes("�")) txt = new TextDecoder("windows-1252").decode(buf);
    return { filas: leerCsv(txt), kits: [] };
  }
  if (nombre.endsWith(".xls")) {
    throw new Error("Este archivo es del formato viejo de Excel (.xls). Abrilo en Excel y usá Guardar como → Libro de Excel (.xlsx), y subí ese.");
  }
  const ExcelJS = (await import("exceljs")).default;
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  // La planilla de carga tiene la hoja "Carga"; si no, se usa la primera.
  const hoja = libro.getWorksheet("Carga") ?? libro.worksheets[0];
  const kits = libro.getWorksheet("Kits y promos");
  return { filas: hoja ? aFilas(hoja) : [], kits: kits ? aFilas(kits) : [] };
}

function aFilas(hoja: import("exceljs").Worksheet): unknown[][] {
  const filas: unknown[][] = [];
  hoja.eachRow({ includeEmpty: true }, (row, n) => {
    const celdas: unknown[] = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => { celdas[c - 1] = valorCelda(cell.value); });
    filas[n - 1] = celdas;
  });
  for (let i = 0; i < filas.length; i++) if (!filas[i]) filas[i] = [];
  return filas;
}
