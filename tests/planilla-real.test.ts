import { it, expect } from "vitest";
import ExcelJS from "exceljs";
import { existsSync } from "node:fs";
import { convertirFilas, detectarEncabezado } from "../lib/importar";

it.skipIf(!existsSync("/tmp/planilla.xlsx"))("importa la planilla real", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile("/tmp/planilla.xlsx");
  const hoja = wb.getWorksheet("Carga") ?? wb.worksheets[0];
  const filas: unknown[][] = [];
  hoja.eachRow({ includeEmpty: true }, (row, n) => { const c: unknown[] = []; row.eachCell({ includeEmpty: true }, (cell, i) => { c[i - 1] = cell.value; }); filas[n - 1] = c; });
  const d = detectarEncabezado(filas)!;
  console.log(d);
  const r = convertirFilas(filas, d.fila, d.mapeo);
  console.log(r.filas.length, r.avisos.slice(0, 5), r.filas.slice(0, 3));
  expect(r.filas.length).toBeGreaterThan(900);
});
