"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useDatos } from "@/lib/datos";
import { buscarProductos } from "@/lib/buscar";
import { pesos } from "@/lib/dinero";
import { costoKit, esKit, stockKit } from "@/lib/kits";
import { ProductoForm } from "@/components/ProductoForm";
import type { Producto } from "@/lib/tipos";

export default function Productos() {
  const { productos } = useDatos();
  const [q, setQ] = useState("");
  const [depto, setDepto] = useState("");
  const [soloBajo, setSoloBajo] = useState(false);
  const [editando, setEditando] = useState<null | { producto?: Producto; base?: Producto }>(null);

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const departamentos = useMemo(() => [...new Set(productos.map((p) => p.departamento))].sort(), [productos]);
  const lista = useMemo(() => {
    let l = q.trim() ? buscarProductos(productos, q, 10000) : [...productos].sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (depto) l = l.filter((p) => p.departamento === depto);
    if (soloBajo) l = l.filter((p) => !esKit(p) && p.stock <= p.stockMinimo);
    return l;
  }, [productos, q, depto, soloBajo]);
  const fila = (p: Producto) => ({ costo: costoKit(p, porId), stock: stockKit(p, porId) });
  const valorStock = productos.reduce((s, p) => s + Math.max(p.stock, 0) * p.costo, 0);

  return (
    <div className="pagina">
      <div className="encabezado">
        <h1>Productos <small>{productos.length} cargados · stock valorizado al costo {pesos(valorStock)}</small></h1>
        <div className="botones">
          <Link className="boton secundario" href="/productos/importar">Importar planilla</Link>
          <button className="primario" onClick={() => setEditando({})}>+ Nuevo producto</button>
        </div>
      </div>
      <div className="filtros">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, marca, variedad o código" />
        <select value={depto} onChange={(e) => setDepto(e.target.value)}>
          <option value="">Todos los departamentos</option>
          {departamentos.map((d) => <option key={d}>{d}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} /> Solo stock bajo</label>
      </div>
      <table className="tabla">
        <thead>
          <tr><th>Producto</th><th>Código</th><th>Departamento</th><th className="num">Costo</th><th className="num">Precio</th><th className="num">Margen</th><th className="num">Stock</th><th></th></tr>
        </thead>
        <tbody>
          {lista.map((p) => { const x = fila(p); return (
            <tr key={p.id} className={p.activo ? "" : "inactivo"} onClick={() => setEditando({ producto: p })}>
              <td><b>{p.nombre}</b>{esKit(p) && <span className="etiqueta">kit</span>}</td>
              <td className="mono">{p.codigo}</td>
              <td>{p.departamento}</td>
              <td className="num">{pesos(x.costo)}</td>
              <td className="num">{pesos(p.precio)}</td>
              <td className="num">{p.precio > 0 && x.costo > 0 ? `${(((p.precio - x.costo) / p.precio) * 100).toFixed(0)}%` : "—"}</td>
              <td className={`num ${!esKit(p) && p.stock <= p.stockMinimo ? "bajo" : ""}`}>{x.stock}</td>
              <td>{!esKit(p) && <button className="enlace" title="Crear otra variedad de este producto" onClick={(e) => { e.stopPropagation(); setEditando({ base: p }); }}>+ variedad</button>}</td>
            </tr>
          ); })}
        </tbody>
      </table>
      {lista.length === 0 && <p className="vacio">No hay productos {q || depto || soloBajo ? "con ese filtro" : "cargados todavía"}.</p>}
      {editando && <ProductoForm {...editando} departamentos={departamentos} onCerrar={() => setEditando(null)} />}
    </div>
  );
}
