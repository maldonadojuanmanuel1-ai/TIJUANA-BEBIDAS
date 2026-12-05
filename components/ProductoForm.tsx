"use client";
import { useState } from "react";
import { Modal } from "./Modal";
import { guardarProducto, nuevoCodigoInterno, useDatos, type DatosProducto } from "@/lib/datos";
import { buscarProductos } from "@/lib/buscar";
import { costoKit } from "@/lib/kits";
import { leerNumero, pesos } from "@/lib/dinero";
import type { Componente, Producto } from "@/lib/tipos";

const VACIO: DatosProducto = {
  codigo: "", nombre: "", marca: "", variedad: "", tamano: "750ml", departamento: "",
  costo: 0, precio: 0, stock: 0, stockMinimo: 0, activo: true,
};

type Texto = Record<Exclude<keyof DatosProducto, "componentes">, string>;
const aTexto = (d: DatosProducto) =>
  Object.fromEntries(Object.entries(d).filter(([k]) => k !== "componentes").map(([k, v]) => [k, typeof v === "boolean" ? (v ? "1" : "") : String(v ?? "")])) as Texto;

export function ProductoForm({ producto, base, departamentos, onCerrar }: {
  producto?: Producto; base?: Producto; departamentos: string[]; onCerrar: () => void;
}) {
  const inicial = producto ?? (base ? { ...base, codigo: "", variedad: "", stock: 0 } : VACIO);
  const [f, setF] = useState<Texto>(aTexto({ ...VACIO, ...inicial }));
  const [nombreManual, setNombreManual] = useState(!!producto && producto.nombre !== armarNombre(aTexto(producto)));
  const [error, setError] = useState("");
  const { productos } = useDatos();
  const porId = new Map(productos.map((p) => [p.id, p]));
  const [kit, setKit] = useState(!!producto?.componentes?.length);
  const [componentes, setComponentes] = useState<Componente[]>(producto?.componentes ?? []);
  const [buscaComp, setBuscaComp] = useState("");
  const candidatos = buscarProductos(productos.filter((p) => !p.componentes?.length && p.id !== producto?.id), buscaComp, 6);

  const set = (k: keyof Texto, v: string) => {
    const nuevo = { ...f, [k]: v };
    if (!nombreManual && (k === "marca" || k === "variedad" || k === "tamano")) nuevo.nombre = armarNombre(nuevo);
    setF(nuevo);
  };
  const costo = kit ? costoKit({ ...VACIO, id: "", actualizado: "", componentes }, porId) : leerNumero(f.costo);
  const precio = leerNumero(f.precio);
  const margen = precio > 0 && costo > 0 ? ((precio - costo) / precio) * 100 : null;
  const markup = costo > 0 && precio > 0 ? ((precio - costo) / costo) * 100 : null;

  const guardar = () => {
    if (kit && !componentes.length) return setError("Agregá los productos que forman el kit.");
    const r = guardarProducto({
      codigo: f.codigo, nombre: f.nombre, marca: f.marca.trim(), variedad: f.variedad.trim(), tamano: f.tamano.trim(),
      departamento: f.departamento.trim() || "Sin departamento",
      costo: kit ? 0 : costo, precio, stock: kit ? 0 : leerNumero(f.stock), stockMinimo: kit ? 0 : leerNumero(f.stockMinimo), activo: f.activo === "1",
      componentes: kit ? componentes : undefined,
    }, producto?.id);
    if (!r.ok) return setError(r.error);
    onCerrar();
  };

  return (
    <Modal titulo={producto ? "Editar producto" : base ? `Nueva variedad de ${base.marca || base.nombre}` : "Nuevo producto"} onCerrar={onCerrar} ancho={620}>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        <label className="ancho">Código de barras
          <div className="con-boton">
            <input autoFocus value={f.codigo} placeholder="Pasá el lector acá" onChange={(e) => set("codigo", e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
            <button type="button" className="secundario" onClick={() => set("codigo", nuevoCodigoInterno())}>Generar código interno</button>
          </div>
        </label>
        <label>Marca / bodega<input value={f.marca} placeholder="Santa Julia" onChange={(e) => set("marca", e.target.value)} /></label>
        <label>Variedad<input value={f.variedad} placeholder="Malbec" list="variedades" onChange={(e) => set("variedad", e.target.value)} /></label>
        <label>Tamaño<input value={f.tamano} placeholder="750ml" onChange={(e) => set("tamano", e.target.value)} /></label>
        <label>Departamento<input value={f.departamento} list="departamentos" placeholder="Vinos tintos" onChange={(e) => set("departamento", e.target.value)} /></label>
        <label className="ancho">Nombre en el ticket
          <input value={f.nombre} onChange={(e) => { setNombreManual(true); set("nombre", e.target.value); }} />
        </label>
        <label className="ancho check"><input type="checkbox" checked={kit} onChange={(e) => setKit(e.target.checked)} /> Es un kit o promo (ej: Fernet + Coca): al venderlo descuenta el stock de cada producto</label>
        {kit && (
          <div className="ancho kit">
            {componentes.map((c, i) => (
              <div className="fila-pago" key={c.productoId}>
                <input inputMode="numeric" style={{ width: 70 }} value={c.cantidad}
                  onChange={(e) => setComponentes(componentes.map((x, j) => (j === i ? { ...x, cantidad: Math.max(leerNumero(e.target.value), 1) } : x)))} />
                <span style={{ flex: 1 }}>{porId.get(c.productoId)?.nombre ?? "(producto borrado)"}</span>
                <button type="button" className="boton-icono" onClick={() => setComponentes(componentes.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <div className="buscador">
              <input value={buscaComp} placeholder="Agregar producto al kit: buscá por nombre o código" onChange={(e) => setBuscaComp(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
              {candidatos.length > 0 && (
                <ul className="sugerencias">
                  {candidatos.map((p) => (
                    <li key={p.id} onMouseDown={(e) => { e.preventDefault(); setBuscaComp("");
                      setComponentes(componentes.some((c) => c.productoId === p.id) ? componentes.map((c) => (c.productoId === p.id ? { ...c, cantidad: c.cantidad + 1 } : c)) : [...componentes, { productoId: p.id, cantidad: 1 }]); }}>
                      <span><b>{p.nombre}</b><small>{p.codigo}</small></span><span className="precio">{pesos(p.precio)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="tenue">Comprando por separado sale {pesos(componentes.reduce((s, c) => s + (porId.get(c.productoId)?.precio ?? 0) * c.cantidad, 0))}. Costo del kit: {pesos(costo)}.</p>
          </div>
        )}
        {!kit && <label>Costo<input inputMode="decimal" value={f.costo} onFocus={(e) => e.target.select()} onChange={(e) => set("costo", e.target.value)} /></label>}
        <label>Precio de venta<input inputMode="decimal" value={f.precio} onFocus={(e) => e.target.select()} onChange={(e) => set("precio", e.target.value)} /></label>
        <p className="ancho tenue">
          {margen !== null ? <>Ganancia por unidad: <b>{pesos(precio - costo)}</b> · margen {margen.toFixed(0)}% · recargo sobre costo {markup!.toFixed(0)}%</> : "Cargá costo y precio para ver la ganancia."}
        </p>
        {!kit && <><label>Stock<input inputMode="numeric" value={f.stock} onFocus={(e) => e.target.select()} onChange={(e) => set("stock", e.target.value)} /></label>
        <label>Avisar cuando queden<input inputMode="numeric" value={f.stockMinimo} onFocus={(e) => e.target.select()} onChange={(e) => set("stockMinimo", e.target.value)} /></label></>}
        <label className="ancho check"><input type="checkbox" checked={f.activo === "1"} onChange={(e) => set("activo", e.target.checked ? "1" : "")} /> Producto activo (se puede vender)</label>
        <datalist id="departamentos">{departamentos.map((d) => <option key={d} value={d} />)}</datalist>
        <datalist id="variedades">{["Malbec", "Cabernet Sauvignon", "Cabernet Franc", "Merlot", "Syrah", "Bonarda", "Pinot Noir", "Blend", "Chardonnay", "Sauvignon Blanc", "Torrontés", "Rosé", "Extra Brut", "Brut Nature", "Dulce"].map((v) => <option key={v} value={v} />)}</datalist>
        {error && <p className="ancho aviso error">{error}</p>}
        <div className="ancho acciones">
          <button type="button" className="secundario" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="primario">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}

function armarNombre(f: Pick<Texto, "marca" | "variedad" | "tamano">) {
  return [f.marca, f.variedad, f.tamano].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
}
