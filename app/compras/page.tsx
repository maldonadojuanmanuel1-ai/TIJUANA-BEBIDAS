"use client";
// Compras, como en Eleventa: compras sugeridas, lista de compras, proveedores e histórico.
// La recepción de mercadería se carga en Inventario > Agregar (con proveedor y costo).
import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { fijarListaCompras, guardarProveedor, proveedoresUsados, useDatos } from "@/lib/datos";
import { ElegirProducto } from "@/components/ElegirProducto";
import { buscarProductos } from "@/lib/buscar";
import { pesos } from "@/lib/dinero";
import { esKit } from "@/lib/kits";
import type { MovimientoInv, Producto, Venta } from "@/lib/tipos";

const fecha = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });
type Seccion = "sugeridas" | "lista" | "proveedores" | "historico";

// Unidades vendidas por producto en los últimos `dias` días (los kits abren sus componentes).
function ritmoDeVenta(ventas: Venta[], productos: Producto[], dias: number) {
  const desde = Date.now() - dias * 864e5;
  const porId = new Map(productos.map((p) => [p.id, p]));
  const u = new Map<string, number>();
  for (const v of ventas) {
    if (v.anulada || Date.parse(v.fecha) < desde) continue;
    for (const it of v.items) {
      const p = porId.get(it.productoId);
      if (p && esKit(p)) for (const c of p.componentes!) u.set(c.productoId, (u.get(c.productoId) ?? 0) + c.cantidad * it.cantidad);
      else u.set(it.productoId, (u.get(it.productoId) ?? 0) + it.cantidad);
    }
  }
  return u;
}

export default function Compras() {
  const datos = useDatos();
  const [seccion, setSeccion] = useState<Seccion>("sugeridas");
  const lista = useMemo(() => new Map(datos.listaCompras.map((x) => [x.productoId, x.cantidad])), [datos.listaCompras]);
  const setLista = fijarListaCompras;
  const ultimoProveedor = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of datos.movInv) if (x.tipo === "compra" && x.proveedor) m.set(x.productoId, x.proveedor);
    return m;
  }, [datos.movInv]);
  return (
    <div className="pagina ancha">
      <div className="encabezado"><h1>Compras</h1></div>
      <div className="pestanas">
        {([["sugeridas", "Compras sugeridas"], ["lista", `Lista de compras${lista.size ? ` (${lista.size})` : ""}`], ["proveedores", "Proveedores"], ["historico", "Histórico de compras"]] as const).map(([id, n]) => (
          <button key={id} className={seccion === id ? "activo" : ""} onClick={() => setSeccion(id)}>{n}</button>
        ))}
      </div>
      {seccion === "sugeridas" && <Sugeridas productos={datos.productos} ventas={datos.ventas} ultimoProveedor={ultimoProveedor} proveedores={proveedoresUsados(datos)}
        onEnviar={(sel) => { setLista(new Map([...lista, ...sel])); setSeccion("lista"); }} />}
      {seccion === "lista" && <Lista productos={datos.productos} lista={lista} setLista={setLista} ultimoProveedor={ultimoProveedor} />}
      {seccion === "proveedores" && <Proveedores />}
      {seccion === "historico" && <Historico productos={datos.productos} movs={datos.movInv} />}
    </div>
  );
}

function Sugeridas({ productos, ventas, ultimoProveedor, proveedores, onEnviar }: {
  productos: Producto[]; ventas: Venta[]; ultimoProveedor: Map<string, string>; proveedores: string[]; onEnviar: (sel: Map<string, number>) => void;
}) {
  const [depto, setDepto] = useState("");
  const [prov, setProv] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const ritmo = useMemo(() => ritmoDeVenta(ventas, productos, 30), [ventas, productos]);
  const departamentos = [...new Set(productos.map((p) => p.departamento))].sort();
  const filas = productos.filter((p) => p.activo && !esKit(p)).map((p) => {
    const porDia = (ritmo.get(p.id) ?? 0) / 30;
    const dias = porDia > 0 ? Math.max(p.stock, 0) / porDia : Infinity;
    const objetivo = Math.max(p.stockMinimo, Math.ceil(porDia * 30));
    return { p, porDia, dias, pedir: Math.max(objetivo - p.stock, 0), proveedor: ultimoProveedor.get(p.id) ?? "" };
  }).filter((f) => (f.p.stock <= f.p.stockMinimo || f.dias < 14) && f.pedir > 0)
    .filter((f) => (!depto || f.p.departamento === depto) && (!prov || f.proveedor === prov))
    .sort((a, b) => a.dias - b.dias || a.p.stock - b.p.stock);
  const todos = filas.length > 0 && filas.every((f) => sel.has(f.p.id));
  return (
    <>
      <p className="tenue">Productos con stock bajo o que, al ritmo de venta de los últimos 30 días, se agotan en menos de 2 semanas. Marcá los que quieras pedir.</p>
      <div className="filtros">
        <select value={depto} onChange={(e) => setDepto(e.target.value)}><option value="">Todos los departamentos</option>{departamentos.map((d) => <option key={d}>{d}</option>)}</select>
        <select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">Todos los proveedores</option>{proveedores.map((d) => <option key={d}>{d}</option>)}</select>
        <button className="primario" disabled={!sel.size} onClick={() => onEnviar(new Map(filas.filter((f) => sel.has(f.p.id)).map((f) => [f.p.id, f.pedir])))}>Enviar {sel.size || ""} a la lista de compras</button>
      </div>
      <table className="tabla">
        <thead><tr>
          <th><input type="checkbox" checked={todos} onChange={() => setSel(todos ? new Set() : new Set(filas.map((f) => f.p.id)))} /></th>
          <th>Código</th><th>Producto</th><th>Departamento</th><th className="num">Existencia</th><th className="num">Mínimo</th><th className="num">Vende por semana</th><th className="num">Le alcanza</th><th className="num">Pedir</th><th>Último proveedor</th>
        </tr></thead>
        <tbody>{filas.map((f) => (
          <tr key={f.p.id} onClick={() => { const s = new Set(sel); if (s.has(f.p.id)) s.delete(f.p.id); else s.add(f.p.id); setSel(s); }}>
            <td><input type="checkbox" readOnly checked={sel.has(f.p.id)} /></td>
            <td className="mono">{f.p.codigo}</td><td><b>{f.p.nombre}</b></td><td>{f.p.departamento}</td>
            <td className={`num ${f.p.stock <= f.p.stockMinimo ? "bajo" : ""}`}>{f.p.stock}</td><td className="num">{f.p.stockMinimo}</td>
            <td className="num">{(f.porDia * 7).toFixed(1)}</td><td className="num">{Number.isFinite(f.dias) ? `${Math.round(f.dias)} días` : "—"}</td>
            <td className="num"><b>{f.pedir}</b></td><td>{f.proveedor || <span className="tenue">sin proveedor</span>}</td>
          </tr>
        ))}</tbody>
      </table>
      {filas.length === 0 && <p className="vacio">No hay nada para reponer con este filtro.</p>}
    </>
  );
}

function Lista({ productos, lista, setLista, ultimoProveedor }: { productos: Producto[]; lista: Map<string, number>; setLista: (m: Map<string, number>) => void; ultimoProveedor: Map<string, string> }) {
  const [copiado, setCopiado] = useState(false);
  const porId = new Map(productos.map((p) => [p.id, p]));
  const items = [...lista.entries()].map(([id, cant]) => ({ p: porId.get(id), cant })).filter((x): x is { p: Producto; cant: number } => !!x.p);
  const grupos = new Map<string, typeof items>();
  for (const it of items) { const k = ultimoProveedor.get(it.p.id) || "Sin proveedor"; grupos.set(k, [...(grupos.get(k) ?? []), it]); }
  const texto = [...grupos.entries()].map(([prov, its]) => `*${prov}*\n${its.map((i) => `- ${i.cant} x ${i.p.nombre}`).join("\n")}`).join("\n\n");
  const agregar = (
    <div className="inv-form" style={{ marginBottom: 12 }}>
      <label className="campo">Agregar un producto a la lista
        <ElegirProducto productos={productos} onElegir={(p) => setLista(new Map(lista).set(p.id, (lista.get(p.id) ?? 0) + 1))} />
      </label>
    </div>
  );
  if (!items.length) return <>{agregar}<p className="vacio">La lista está vacía. Agregá productos acá arriba o desde <b>Compras sugeridas</b>.</p></>;
  return (
    <>
      {agregar}
      <p className="tenue">Agrupada por el último proveedor de cada producto. Podés copiarla para mandarla por WhatsApp.</p>
      {[...grupos.entries()].map(([prov, its]) => (
        <section key={prov} className="panel" style={{ marginBottom: 10 }}>
          <h2>{prov}</h2>
          <table className="tabla resumen"><tbody>{its.map((i) => (
            <tr key={i.p.id}>
              <td>{i.p.nombre}</td>
              <td className="num" style={{ width: 120 }}><input inputMode="numeric" value={i.cant} onChange={(e) => setLista(new Map(lista).set(i.p.id, Math.max(0, Number(e.target.value) || 0)))} /></td>
              <td className="num tenue">{pesos(i.p.costo * i.cant)}</td>
              <td style={{ width: 40 }}><button className="boton-icono" onClick={() => { const m = new Map(lista); m.delete(i.p.id); setLista(m); }}>✕</button></td>
            </tr>
          ))}</tbody></table>
        </section>
      ))}
      <p>Total estimado al último costo: <b>{pesos(items.reduce((s, i) => s + i.p.costo * i.cant, 0))}</b></p>
      <div className="botones">
        <button className="primario" onClick={() => { navigator.clipboard?.writeText(texto); setCopiado(true); }}>{copiado ? "¡Copiada!" : "Copiar lista para WhatsApp"}</button>
        <a className="boton" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">Abrir en WhatsApp</a>
        <button className="secundario" onClick={() => setLista(new Map())}>Vaciar lista</button>
      </div>
      <p className="tenue">Cuando llegue la mercadería, cargala en <Link href="/inventario">Inventario › Agregar</Link> con el proveedor y el costo de la factura.</p>
    </>
  );
}

function Proveedores() {
  const datos = useDatos();
  const [edit, setEdit] = useState<{ id?: string; nombre: string; telefono: string; contacto: string; notas: string } | null>(null);
  const [error, setError] = useState("");
  const nombres = proveedoresUsados(datos);
  const filas = nombres.map((n) => {
    const p = datos.proveedores.find((x) => x.nombre === n);
    const compras = datos.movInv.filter((m) => m.tipo === "compra" && m.proveedor === n);
    return { n, p, total: compras.reduce((s, m) => s + m.cantidad * (m.costoUnit ?? 0), 0), productos: new Set(compras.map((m) => m.productoId)).size, ultima: compras.at(-1)?.fecha };
  });
  return (
    <>
      <div className="botones"><button className="primario" onClick={() => { setEdit({ nombre: "", telefono: "", contacto: "", notas: "" }); setError(""); }}>+ Nuevo proveedor</button></div>
      {edit && (
        <form className="panel" style={{ margin: "12px 0" }} onSubmit={(e) => { e.preventDefault(); const err = guardarProveedor({ nombre: edit.nombre, telefono: edit.telefono, contacto: edit.contacto, notas: edit.notas }, edit.id); if (err) setError(err); else setEdit(null); }}>
          <div className="formulario">
            <label>Nombre<input autoFocus value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} /></label>
            <label>Teléfono / WhatsApp<input value={edit.telefono} onChange={(e) => setEdit({ ...edit, telefono: e.target.value })} /></label>
            <label>Contacto (vendedor)<input value={edit.contacto} onChange={(e) => setEdit({ ...edit, contacto: e.target.value })} /></label>
            <label>Notas<input value={edit.notas} onChange={(e) => setEdit({ ...edit, notas: e.target.value })} placeholder="Ej: entrega martes, pedido mínimo" /></label>
          </div>
          {error && <p className="alerta">{error}</p>}
          <div className="acciones"><button type="button" className="secundario" onClick={() => setEdit(null)}>Cancelar</button><button className="primario">Guardar</button></div>
        </form>
      )}
      <table className="tabla">
        <thead><tr><th>Proveedor</th><th>Teléfono</th><th>Contacto</th><th className="num">Productos</th><th className="num">Comprado</th><th>Última compra</th></tr></thead>
        <tbody>{filas.map((f) => (
          <tr key={f.n} onClick={() => setEdit({ id: f.p?.id, nombre: f.n, telefono: f.p?.telefono ?? "", contacto: f.p?.contacto ?? "", notas: f.p?.notas ?? "" })}>
            <td><b>{f.n}</b></td><td>{f.p?.telefono}</td><td>{f.p?.contacto}</td><td className="num">{f.productos}</td><td className="num">{pesos(f.total)}</td><td>{f.ultima ? fecha(f.ultima) : "—"}</td>
          </tr>
        ))}</tbody>
      </table>
      {filas.length === 0 && <p className="vacio">Todavía no hay proveedores.</p>}
    </>
  );
}

function Historico({ productos, movs }: { productos: Producto[]; movs: MovimientoInv[] }) {
  const [vista, setVista] = useState<"producto" | "factura">("producto");
  return (
    <>
      <div className="segmentos chico">
        <button className={vista === "producto" ? "activo" : ""} onClick={() => setVista("producto")}>Por producto (evolución del costo)</button>
        <button className={vista === "factura" ? "activo" : ""} onClick={() => setVista("factura")}>Por factura / remito</button>
      </div>
      {vista === "producto" ? <PorProducto productos={productos} movs={movs} /> : <PorFactura productos={productos} movs={movs} />}
    </>
  );
}

function PorFactura({ productos, movs }: { productos: Producto[]; movs: MovimientoInv[] }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const nombre = new Map(productos.map((p) => [p.id, p.nombre]));
  const g = new Map<string, MovimientoInv[]>();
  for (const m of movs) if (m.tipo === "compra") { const k = `${m.fecha.slice(0, 10)}|${m.proveedor || "Sin proveedor"}|${m.comprobante || ""}`; g.set(k, [...(g.get(k) ?? []), m]); }
  const filas = [...g.entries()].reverse();
  return (
    <>
      <table className="tabla">
        <thead><tr><th>Fecha</th><th>Proveedor</th><th>Comprobante</th><th className="num">Productos</th><th className="num">Total</th></tr></thead>
        <tbody>{filas.map(([k, ms]) => { const [f, prov, comp] = k.split("|"); return (
          <Fragment key={k}>
            <tr onClick={() => setAbierto(abierto === k ? null : k)}><td>{fecha(f + "T12:00:00")}</td><td><b>{prov}</b></td><td>{comp}</td><td className="num">{ms.length}</td><td className="num">{pesos(ms.reduce((s, m) => s + m.cantidad * (m.costoUnit ?? 0), 0))}</td></tr>
            {abierto === k && <tr className="detalle-venta"><td colSpan={5}><ul>{ms.map((m) => <li key={m.id}>{m.cantidad} × {nombre.get(m.productoId)} a {pesos(m.costoUnit ?? 0)}</li>)}</ul></td></tr>}
          </Fragment>
        ); })}</tbody>
      </table>
      {filas.length === 0 && <p className="vacio">Todavía no hay compras cargadas. Se cargan en Inventario › Agregar.</p>}
    </>
  );
}
// Por producto: a quién se le compró cada producto, a qué costo y cómo evolucionó.
function PorProducto({ productos, movs }: { productos: Producto[]; movs: MovimientoInv[] }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const coinciden = useMemo(() => (q.trim() ? new Set(buscarProductos(productos, q, 10000).map((p) => p.id)) : null), [productos, q]);
  const compras = movs.filter((m) => m.tipo === "compra");
  const porProd = useMemo(() => {
    const m = new Map<string, MovimientoInv[]>();
    for (const c of compras) m.set(c.productoId, [...(m.get(c.productoId) ?? []), c]);
    return m;
  }, [compras]);
  const filas = productos.filter((p) => porProd.has(p.id) && (!coinciden || coinciden.has(p.id))).map((p) => {
    const cs = porProd.get(p.id)!;
    const costos = cs.map((c) => c.costoUnit ?? 0);
    const primero = costos[0], ultimo = costos.at(-1)!;
    const porProv = new Map<string, number>();
    for (const c of cs) { const k = c.proveedor || "Sin proveedor"; if (!porProv.has(k) || (c.costoUnit ?? Infinity) < porProv.get(k)!) porProv.set(k, c.costoUnit ?? 0); }
    const mejor = [...porProv.entries()].sort((a, b) => a[1] - b[1])[0];
    return { p, cs, primero, ultimo, cambio: primero ? (ultimo - primero) / primero : 0, mejor };
  }).sort((a, b) => b.cambio - a.cambio);
  return (
    <>
      <p className="tenue">Cada vez que agregás inventario con proveedor y costo, queda acá. Tocá un producto para ver todas sus compras.</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto" style={{ marginBottom: 10 }} />
      <table className="tabla">
        <thead><tr><th>Producto</th><th className="num">Compras</th><th className="num">Primer costo</th><th className="num">Último costo</th><th className="num">Variación</th><th>Más barato en</th></tr></thead>
        <tbody>
          {filas.map((f) => (
            <Fragment key={f.p.id}>
              <tr onClick={() => setAbierto(abierto === f.p.id ? null : f.p.id)}>
                <td><b>{f.p.nombre}</b></td><td className="num">{f.cs.length}</td><td className="num">{pesos(f.primero)}</td><td className="num">{pesos(f.ultimo)}</td>
                <td className={`num ${f.cambio > 0 ? "bajo" : ""}`}>{f.cambio > 0 ? "▲" : f.cambio < 0 ? "▼" : ""} {Math.abs(Math.round(f.cambio * 100))}%</td>
                <td>{f.mejor[0]} ({pesos(f.mejor[1])})</td>
              </tr>
              {(abierto === f.p.id || filas.length === 1) && (
                <tr className="detalle-venta"><td colSpan={6}>
                  <ul>{[...f.cs].reverse().map((c) => <li key={c.id}>{fecha(c.fecha)} · {c.proveedor || "Sin proveedor"}{c.comprobante && ` (${c.comprobante})`} · {c.cantidad} u. a {pesos(c.costoUnit ?? 0)}</li>)}</ul>
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {filas.length === 0 && <p className="vacio">Todavía no hay compras cargadas.</p>}
    </>
  );
}
