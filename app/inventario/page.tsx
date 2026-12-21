"use client";
// Inventario, con las mismas opciones que Eleventa: agregar, ajustes, bajos,
// reporte de inventario, reporte de movimientos y kardex.
import { useMemo, useState } from "react";
import { agregarInventario, ajustarInventario, proveedoresUsados, useDatos } from "@/lib/datos";
import { leerNumero, pesos } from "@/lib/dinero";
import { esKit } from "@/lib/kits";
import { ElegirProducto } from "@/components/ElegirProducto";
import type { MovimientoInv, Producto } from "@/lib/tipos";

const SECCIONES = [
  { id: "agregar", nombre: "Agregar" },
  { id: "ajustes", nombre: "Ajustes" },
  { id: "bajos", nombre: "Productos bajos en inventario" },
  { id: "reporte", nombre: "Reporte de inventario" },
  { id: "movimientos", nombre: "Reporte de movimientos" },
  { id: "kardex", nombre: "Kardex de inventario" },
] as const;
type Seccion = (typeof SECCIONES)[number]["id"];

const fecha = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const TIPOS: Record<MovimientoInv["tipo"], string> = { compra: "Compra", ajuste: "Ajuste", venta: "Venta", anulacion: "Venta anulada", devolucion: "Devolución" };

export default function Inventario() {
  const datos = useDatos();
  const [seccion, setSeccion] = useState<Seccion>("agregar");
  return (
    <div className="pagina">
      <div className="encabezado"><h1>Inventario</h1></div>
      <div className="pestanas">
        {SECCIONES.map((s) => <button key={s.id} className={seccion === s.id ? "activo" : ""} onClick={() => setSeccion(s.id)}>{s.nombre}</button>)}
      </div>
      {seccion === "agregar" && <Agregar productos={datos.productos} proveedores={proveedoresUsados(datos)} />}
      {seccion === "ajustes" && <Ajustes productos={datos.productos} />}
      {seccion === "bajos" && <Bajos productos={datos.productos} />}
      {seccion === "reporte" && <Reporte productos={datos.productos} />}
      {seccion === "movimientos" && <Movimientos productos={datos.productos} movs={datos.movInv} />}
      {seccion === "kardex" && <Kardex productos={datos.productos} movs={datos.movInv} />}
    </div>
  );
}

function Agregar({ productos, proveedores }: { productos: Producto[]; proveedores: string[] }) {
  const [p, setP] = useState<Producto | null>(null);
  const [cant, setCant] = useState("");
  const [costo, setCosto] = useState("");
  const [precio, setPrecio] = useState("");
  const [prov, setProv] = useState("");
  const [comp, setComp] = useState("");
  const [hecho, setHecho] = useState("");
  const actual = p ? productos.find((x) => x.id === p.id) ?? p : null;
  const c = leerNumero(costo);
  const margen = actual && c > 0 ? ((leerNumero(precio) || actual.precio) - c) / (leerNumero(precio) || actual.precio) : null;
  const guardar = () => {
    if (!actual || !(leerNumero(cant) > 0)) return;
    agregarInventario(actual.id, leerNumero(cant), c > 0 ? c : null, prov, comp, leerNumero(precio) > 0 ? leerNumero(precio) : null);
    setHecho(`Se sumaron ${leerNumero(cant)} de ${actual.nombre}.`);
    setP(null); setCant(""); setCosto(""); setPrecio("");
  };
  return (
    <div className="inv-form">
      <p className="tenue">Cuando llega mercadería: escaneá cada producto y cargá cantidad y costo de la factura. El proveedor y el comprobante quedan para la próxima fila.</p>
      <div className="formulario">
        <label>Proveedor<input list="proveedores" value={prov} onChange={(e) => setProv(e.target.value)} placeholder="Ej: Distribuidora Norte" /></label>
        <label>Factura / remito<input value={comp} onChange={(e) => setComp(e.target.value)} placeholder="Opcional" /></label>
        <datalist id="proveedores">{proveedores.map((x) => <option key={x} value={x} />)}</datalist>
      </div>
      <label className="campo">Producto<ElegirProducto autoFocus productos={productos} onElegir={(x) => { setP(x); setCosto(String(x.costo)); setHecho(""); }} /></label>
      {hecho && <div className="aviso ok">{hecho}</div>}
      {actual && (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
          <h2>{actual.nombre}</h2>
          <p className="tenue">Stock actual {actual.stock} · costo actual {pesos(actual.costo)} · precio {pesos(actual.precio)}</p>
          <div className="formulario">
            <label>Cantidad que entra<input autoFocus inputMode="numeric" value={cant} onChange={(e) => setCant(e.target.value)} /></label>
            <label>Costo unitario (factura)<input inputMode="decimal" value={costo} onFocus={(e) => e.target.select()} onChange={(e) => setCosto(e.target.value)} /></label>
            <label>Nuevo precio de venta<input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder={`${actual.precio} (sin cambio)`} /></label>
            <label>Margen con este costo<span className={margen !== null && margen < 0.25 ? "alerta" : ""}>{margen === null ? "—" : `${Math.round(margen * 100)}%`}</span></label>
          </div>
          {c > 0 && c !== actual.costo && <p className="tenue">El costo cambia {c > actual.costo ? "▲" : "▼"} {Math.abs(Math.round(((c - actual.costo) / actual.costo) * 100))}% respecto del anterior.</p>}
          <div className="acciones"><button className="secundario" type="button" onClick={() => setP(null)}>Cancelar</button><button className="primario" disabled={!(leerNumero(cant) > 0)}>Agregar al inventario</button></div>
        </form>
      )}
    </div>
  );
}

function Ajustes({ productos }: { productos: Producto[] }) {
  const [p, setP] = useState<Producto | null>(null);
  const [contado, setContado] = useState("");
  const [nota, setNota] = useState("");
  const [hecho, setHecho] = useState("");
  const actual = p ? productos.find((x) => x.id === p.id) ?? p : null;
  return (
    <div className="inv-form">
      <p className="tenue">Contá lo que hay en el estante y cargalo. El sistema registra la diferencia (rotura, faltante, error de carga).</p>
      <label className="campo">Producto<ElegirProducto autoFocus productos={productos} onElegir={(x) => { setP(x); setContado(""); setHecho(""); }} /></label>
      {hecho && <div className="aviso ok">{hecho}</div>}
      {actual && (
        <form className="panel" onSubmit={(e) => {
          e.preventDefault();
          if (contado === "") return;
          const n = Math.round(leerNumero(contado));
          ajustarInventario(actual.id, n, nota);
          setHecho(`${actual.nombre}: stock ${actual.stock} → ${n}.`);
          setP(null); setNota("");
        }}>
          <h2>{actual.nombre}</h2>
          <div className="formulario">
            <label>Según el sistema<b>{actual.stock}</b></label>
            <label>Contado<input autoFocus inputMode="numeric" value={contado} onChange={(e) => setContado(e.target.value)} /></label>
            <label className="ancho">Motivo<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: rotura, conteo mensual" /></label>
          </div>
          {contado !== "" && <p>Diferencia: <b>{Math.round(leerNumero(contado)) - actual.stock}</b> ({pesos((Math.round(leerNumero(contado)) - actual.stock) * actual.costo)} al costo)</p>}
          <div className="acciones"><button className="primario" disabled={contado === ""}>Guardar ajuste</button></div>
        </form>
      )}
    </div>
  );
}

function Bajos({ productos }: { productos: Producto[] }) {
  const lista = productos.filter((p) => p.activo && !esKit(p) && p.stock <= p.stockMinimo).sort((a, b) => a.stock - b.stock);
  return (
    <>
      <p className="tenue">{lista.length} productos con stock en el mínimo o menos. Sirve como lista para pedir.</p>
      <table className="tabla">
        <thead><tr><th>Producto</th><th>Departamento</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Costo</th></tr></thead>
        <tbody>{lista.map((p) => <tr key={p.id}><td><b>{p.nombre}</b></td><td>{p.departamento}</td><td className="num bajo">{p.stock}</td><td className="num">{p.stockMinimo}</td><td className="num">{pesos(p.costo)}</td></tr>)}</tbody>
      </table>
    </>
  );
}

function Reporte({ productos }: { productos: Producto[] }) {
  const fisicos = productos.filter((p) => p.activo && !esKit(p));
  const porDepto = useMemo(() => {
    const m = new Map<string, { unidades: number; costo: number; venta: number }>();
    for (const p of fisicos) {
      const g = m.get(p.departamento) ?? { unidades: 0, costo: 0, venta: 0 };
      const s = Math.max(p.stock, 0);
      g.unidades += s; g.costo += s * p.costo; g.venta += s * p.precio;
      m.set(p.departamento, g);
    }
    return [...m.entries()].sort((a, b) => b[1].costo - a[1].costo);
  }, [fisicos]);
  const tot = porDepto.reduce((s, [, g]) => ({ unidades: s.unidades + g.unidades, costo: s.costo + g.costo, venta: s.venta + g.venta }), { unidades: 0, costo: 0, venta: 0 });
  return (
    <>
      <div className="tarjetas">
        <div className="tarjeta"><span>Unidades en stock</span><b>{tot.unidades}</b></div>
        <div className="tarjeta"><span>Valor al costo</span><b>{pesos(tot.costo)}</b></div>
        <div className="tarjeta"><span>Valor a precio de venta</span><b>{pesos(tot.venta)}</b></div>
        <div className="tarjeta"><span>Ganancia potencial</span><b>{pesos(tot.venta - tot.costo)}</b></div>
      </div>
      <h2>Por departamento</h2>
      <table className="tabla">
        <thead><tr><th>Departamento</th><th className="num">Unidades</th><th className="num">Al costo</th><th className="num">A precio de venta</th><th className="num">% del inventario</th></tr></thead>
        <tbody>{porDepto.map(([d, g]) => <tr key={d}><td>{d}</td><td className="num">{g.unidades}</td><td className="num">{pesos(g.costo)}</td><td className="num">{pesos(g.venta)}</td><td className="num">{tot.costo ? Math.round((g.costo / tot.costo) * 100) : 0}%</td></tr>)}</tbody>
      </table>
    </>
  );
}

function Movimientos({ productos, movs }: { productos: Producto[]; movs: MovimientoInv[] }) {
  const [tipo, setTipo] = useState("");
  const [prod, setProd] = useState<Producto | null>(null);
  const nombre = useMemo(() => new Map(productos.map((p) => [p.id, p.nombre])), [productos]);
  const lista = movs.filter((m) => (!tipo || m.tipo === tipo) && (!prod || m.productoId === prod.id)).slice(-500).reverse();
  return (
    <>
      <div className="filtros">
        {prod ? <button onClick={() => setProd(null)}>✕ {prod.nombre}</button> : <ElegirProducto productos={productos} onElegir={setProd} />}
        <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos los movimientos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="tenue">{lista.length} movimientos</span>
      </div>
      <table className="tabla">
        <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th className="num">Cantidad</th><th className="num">Antes</th><th className="num">Después</th><th>Detalle</th></tr></thead>
        <tbody>
          {lista.map((m) => (
            <tr key={m.id}>
              <td>{fecha(m.fecha)}</td><td>{nombre.get(m.productoId) ?? "?"}</td><td>{TIPOS[m.tipo]}</td>
              <td className={`num ${m.cantidad < 0 ? "bajo" : ""}`}>{m.cantidad > 0 ? "+" : ""}{m.cantidad}</td>
              <td className="num">{m.stockAntes}</td><td className="num">{m.stockDespues}</td>
              <td className="tenue">{m.ventaNumero ? `Venta #${m.ventaNumero}` : [m.proveedor, m.comprobante, m.costoUnit !== undefined ? pesos(m.costoUnit) : "", m.nota].filter(Boolean).join(" · ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {lista.length === 0 && <p className="vacio">Sin movimientos todavía. Se registran desde ahora con cada venta, compra y ajuste.</p>}
    </>
  );
}


// Kardex: la historia de un producto, movimiento por movimiento, con costo.
function Kardex({ productos, movs }: { productos: Producto[]; movs: MovimientoInv[] }) {
  const [prod, setProd] = useState<Producto | null>(null);
  const actual = prod ? productos.find((p) => p.id === prod.id) ?? prod : null;
  const lista = actual ? movs.filter((m) => m.productoId === actual.id) : [];
  const entradas = lista.filter((m) => m.cantidad > 0).reduce((s, m) => s + m.cantidad, 0);
  const salidas = -lista.filter((m) => m.cantidad < 0).reduce((s, m) => s + m.cantidad, 0);
  return (
    <>
      <div className="inv-form"><label className="campo">Producto<ElegirProducto autoFocus productos={productos} onElegir={setProd} /></label></div>
      {actual && (
        <>
          <h2>{actual.nombre}</h2>
          <div className="tarjetas">
            <div className="tarjeta chica"><span>Existencia</span><b>{actual.stock}</b></div>
            <div className="tarjeta chica"><span>Entradas</span><b>{entradas}</b></div>
            <div className="tarjeta chica"><span>Salidas</span><b>{salidas}</b></div>
            <div className="tarjeta chica"><span>Costo actual</span><b>{pesos(actual.costo)}</b></div>
          </div>
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Movimiento</th><th className="num">Entrada</th><th className="num">Salida</th><th className="num">Existencia</th><th className="num">Costo unit.</th><th>Detalle</th></tr></thead>
            <tbody>{[...lista].reverse().map((m) => (
              <tr key={m.id}>
                <td>{fecha(m.fecha)}</td><td>{TIPOS[m.tipo]}</td>
                <td className="num">{m.cantidad > 0 ? m.cantidad : ""}</td><td className="num">{m.cantidad < 0 ? -m.cantidad : ""}</td>
                <td className="num"><b>{m.stockDespues}</b></td><td className="num">{m.costoUnit !== undefined ? pesos(m.costoUnit) : ""}</td>
                <td className="tenue">{m.ventaNumero ? `Venta #${m.ventaNumero}` : [m.proveedor, m.comprobante, m.nota].filter(Boolean).join(" · ")}</td>
              </tr>
            ))}</tbody>
          </table>
          {lista.length === 0 && <p className="vacio">Este producto no tiene movimientos registrados todavía.</p>}
        </>
      )}
    </>
  );
}
