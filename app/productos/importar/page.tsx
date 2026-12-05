"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { CAMPOS, convertirFilas, detectarEncabezado, type Campo, type Mapeo } from "@/lib/importar";
import { leerArchivo } from "@/lib/leerExcel";
import { importarKits, importarProductos, useDatos } from "@/lib/datos";
import { leerKits, type KitLeido } from "@/lib/kits";
import { pesos } from "@/lib/dinero";

export default function Importar() {
  const { productos } = useDatos();
  const [filas, setFilas] = useState<unknown[][] | null>(null);
  const [encabezado, setEncabezado] = useState(0);
  const [mapeo, setMapeo] = useState<Mapeo>({});
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState<{ nuevos: number; actualizados: number; kits: number; avisosKits: string[] } | null>(null);
  const [kits, setKits] = useState<KitLeido[]>([]);

  const abrir = async (archivo?: File) => {
    if (!archivo) return;
    setError(""); setHecho(null);
    try {
      const { filas: f, kits: k } = await leerArchivo(archivo);
      setKits(leerKits(k));
      const det = detectarEncabezado(f);
      if (!det) throw new Error("No encontré la fila de títulos (Código, Descripción, Precio...). Revisá que sea el listado de productos.");
      setFilas(f); setEncabezado(det.fila); setMapeo(det.mapeo);
    } catch (e) {
      setFilas(null);
      setError(e instanceof Error ? e.message : "No pude leer el archivo.");
    }
  };

  const titulos = filas?.[encabezado] ?? [];
  const resultado = useMemo(() => (filas ? convertirFilas(filas, encabezado, mapeo) : null), [filas, encabezado, mapeo]);
  const existentes = new Set(productos.map((p) => p.codigo));
  const actualiza = resultado?.filas.filter((r) => r.codigo && existentes.has(r.codigo)).length ?? 0;
  const faltaObligatorio = CAMPOS.filter((c) => c.obligatorio && mapeo[c.id] === undefined && !(c.id === "nombre" && mapeo.marca !== undefined));

  return (
    <div className="pagina">
      <div className="encabezado">
        <h1>Importar productos</h1>
        <Link className="boton secundario" href="/productos">Volver a productos</Link>
      </div>
      <p>Subí la planilla de carga (o el Excel exportado de Eleventa). Acepta .xlsx y .csv. Si un código ya existe, se actualiza ese producto en vez de duplicarlo.</p>
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => abrir(e.target.files?.[0])} />
      {error && <p className="aviso error">{error}</p>}
      {hecho && (
        <p className="aviso ok">
          Listo: {hecho.nuevos} productos nuevos y {hecho.actualizados} actualizados{hecho.kits ? `, y ${hecho.kits} kits` : ""}. <Link href="/productos">Ver productos</Link>
        </p>
      )}
      {hecho && hecho.avisosKits.length > 0 && <ul className="aviso error">{hecho.avisosKits.map((a, i) => <li key={i}>{a}</li>)}</ul>}

      {filas && resultado && !hecho && (
        <>
          <h2>1. Revisá qué columna es cada dato</h2>
          <div className="mapeo">
            {CAMPOS.map((c) => (
              <label key={c.id}>{c.nombre}{c.obligatorio && " *"}
                <select value={mapeo[c.id] ?? ""} onChange={(e) => setMapeo({ ...mapeo, [c.id as Campo]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                  <option value="">(no está)</option>
                  {titulos.map((t, i) => <option key={i} value={i}>{String(t || `Columna ${i + 1}`)}</option>)}
                </select>
              </label>
            ))}
          </div>

          <h2>2. Vista previa ({resultado.filas.length} productos)</h2>
          {resultado.avisos.length > 0 && (
            <details className="aviso error">
              <summary>{resultado.avisos.length} avisos para revisar</summary>
              <ul>{resultado.avisos.slice(0, 200).map((a, i) => <li key={i}>{a}</li>)}</ul>
            </details>
          )}
          <table className="tabla">
            <thead><tr><th>Fila</th><th>Código</th><th>Nombre</th><th>Marca</th><th>Variedad</th><th>Departamento</th><th className="num">Costo</th><th className="num">Precio</th><th className="num">Stock</th></tr></thead>
            <tbody>
              {resultado.filas.slice(0, 100).map((r) => (
                <tr key={r.fila}>
                  <td>{r.fila}</td>
                  <td className="mono">{r.codigo || <i className="tenue">interno</i>}</td>
                  <td>{r.nombre}</td><td>{r.marca}</td><td>{r.variedad}</td><td>{r.departamento}</td>
                  <td className="num">{pesos(r.costo)}</td><td className="num">{pesos(r.precio)}</td><td className="num">{r.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {resultado.filas.length > 100 && <p className="tenue">Mostrando 100 de {resultado.filas.length}.</p>}

          <div className="acciones">
            {faltaObligatorio.length > 0 && <span className="alerta">Falta elegir: {faltaObligatorio.map((c) => c.nombre).join(", ")}</span>}
            <button className="primario grande" disabled={faltaObligatorio.length > 0 || !resultado.filas.length}
              onClick={() => {
                const r = importarProductos(resultado.filas);
                const k = kits.length ? importarKits(kits) : { cargados: 0, avisos: [] };
                setHecho({ ...r, kits: k.cargados, avisosKits: k.avisos });
              }}>
              Importar {resultado.filas.length} productos{kits.length ? ` y ${kits.length} kits` : ""}{actualiza ? ` (${actualiza} ya existen y se actualizan)` : ""}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
