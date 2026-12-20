"use client";
// Ventanas de la pantalla de venta que copian las de Eleventa:
// Artículo común (Ctrl+P / INS), Buscar (F10), Entradas/Salidas de efectivo (F7/F8) y Verificador de precios (F9).
import { useMemo, useState } from "react";
import { Modal } from "./Modal";
import { leerNumero, pesos } from "@/lib/dinero";
import { buscarProductos } from "@/lib/buscar";
import { buscarPorCodigo, guardarCliente, movimientoCaja } from "@/lib/datos";
import { normalizar } from "@/lib/importar";
import { stockKit } from "@/lib/kits";
import type { Cliente, Producto } from "@/lib/tipos";

export function ArticuloComunModal({ onAgregar, onCerrar }: { onAgregar: (nombre: string, precio: number, cantidad: number) => void; onCerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [precio, setPrecio] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const ok = leerNumero(precio) > 0 && leerNumero(cantidad) > 0;
  return (
    <Modal titulo="Artículo común (Ctrl+P / INS)" onCerrar={onCerrar}>
      <p className="tenue">Para vender algo que no está cargado. No mueve stock.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (ok) { onAgregar(nombre.trim() || "Artículo común", leerNumero(precio), leerNumero(cantidad)); onCerrar(); } }}>
        <label className="campo">Descripción<input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Hielo, bolsa, copa" /></label>
        <div className="formulario">
          <label>Precio<input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="0" /></label>
          <label>Cantidad<input inputMode="numeric" value={cantidad} onFocus={(e) => e.target.select()} onChange={(e) => setCantidad(e.target.value)} /></label>
        </div>
        <div className="acciones"><button type="submit" className="primario" disabled={!ok}>Agregar (Enter)</button></div>
      </form>
    </Modal>
  );
}

export function BuscarModal({ productos, porId, onElegir, onCerrar }: {
  productos: Producto[]; porId: Map<string, Producto>; onElegir: (p: Producto) => void; onCerrar: () => void;
}) {
  const [q, setQ] = useState("");
  const [marcado, setMarcado] = useState(0);
  const lista = useMemo(
    () => (q.trim() ? buscarProductos(productos, q, 200) : productos.filter((p) => p.activo).sort((a, b) => a.nombre.localeCompare(b.nombre)).slice(0, 200)),
    [productos, q],
  );
  const elegir = (p?: Producto) => { if (p) { onElegir(p); onCerrar(); } };
  return (
    <Modal titulo="Buscar producto (F10)" onCerrar={onCerrar} ancho={820}>
      <input autoFocus className="entrada-grande" value={q} placeholder="Nombre, marca, variedad, departamento o código"
        onChange={(e) => { setQ(e.target.value); setMarcado(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setMarcado((m) => Math.min(m + 1, lista.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(m - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); elegir(lista[marcado]); }
        }} />
      <div className="lista-buscar">
        <table className="tabla">
          <thead><tr><th>Producto</th><th>Departamento</th><th className="num">Precio</th><th className="num">Stock</th></tr></thead>
          <tbody>
            {lista.map((p, i) => (
              <tr key={p.id} className={i === marcado ? "marcado" : ""} onClick={() => elegir(p)}>
                <td><b>{p.nombre}</b><small className="mono"> {p.codigo}</small></td>
                <td>{p.departamento}</td>
                <td className="num">{pesos(p.precio)}</td>
                <td className="num">{stockKit(p, porId)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {lista.length === 0 && <p className="vacio">No encontré productos.</p>}
      </div>
    </Modal>
  );
}

export function CajaModal({ tipo, onHecho, onCerrar }: { tipo: "entrada" | "salida"; onHecho: (texto: string) => void; onCerrar: () => void }) {
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  const m = leerNumero(monto);
  const titulo = tipo === "entrada" ? "Entrada de efectivo (F7)" : "Salida de efectivo (F8)";
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}>
      <p className="tenue">{tipo === "entrada" ? "Plata que se pone en la caja (ej: cambio)." : "Plata que se saca de la caja (ej: pago a un proveedor, retiro)."} Se descuenta en el corte.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (m > 0) { movimientoCaja(tipo, m, concepto); onHecho(`${tipo === "entrada" ? "Entrada" : "Salida"} de ${pesos(m)} registrada.`); onCerrar(); } }}>
        <label className="campo">Monto<input autoFocus className="entrada-grande" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" /></label>
        <label className="campo">Concepto<input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder={tipo === "entrada" ? "Ej: cambio" : "Ej: pago a Distribuidora X"} /></label>
        <div className="acciones"><button type="submit" className="primario" disabled={!(m > 0)}>Registrar (Enter)</button></div>
      </form>
    </Modal>
  );
}

export function VerificadorModal({ productos, porId, onCerrar }: { productos: Producto[]; porId: Map<string, Producto>; onCerrar: () => void }) {
  const [q, setQ] = useState("");
  const [visto, setVisto] = useState<Producto | null | "nada">(null);
  const buscar = () => {
    const p = buscarPorCodigo(q) ?? buscarProductos(productos, q, 1)[0];
    setVisto(p ?? "nada");
    setQ("");
  };
  return (
    <Modal titulo="Verificador de precios (F9)" onCerrar={onCerrar}>
      <p className="tenue">Escaneá un producto para ver precio y stock sin agregarlo a la venta.</p>
      <form onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <input autoFocus className="entrada-grande" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código o nombre" />
      </form>
      {visto === "nada" && <p className="alerta">No encontré ese producto.</p>}
      {visto && visto !== "nada" && (
        <div className="verificador">
          <b>{visto.nombre}</b>
          <strong>{pesos(visto.precio)}</strong>
          <span>Stock: {stockKit(visto, porId)} · {visto.departamento}</span>
        </div>
      )}
    </Modal>
  );
}

// Asignar cliente al ticket (para fiado o para saber quién compra).
export function AsignarClienteModal({ clientes, saldoDe, actual, onElegir, onCerrar }: {
  clientes: Cliente[]; saldoDe: (id: string) => number; actual?: string; onElegir: (id: string | undefined) => void; onCerrar: () => void;
}) {
  const [q, setQ] = useState("");
  const [marcado, setMarcado] = useState(0);
  const [nuevo, setNuevo] = useState(false);
  const lista = clientes.filter((c) => c.activo && (!q.trim() || normalizar(`${c.folio} ${c.nombre} ${c.telefono}`).includes(normalizar(q))));
  const elegir = (c?: Cliente) => { if (c) { onElegir(c.id); onCerrar(); } };
  if (nuevo) return (
    <Modal titulo="Nuevo cliente" onCerrar={onCerrar}>
      <ClienteRapido nombreInicial={q} onListo={(id) => { onElegir(id); onCerrar(); }} />
    </Modal>
  );
  return (
    <Modal titulo="Asignar cliente" onCerrar={onCerrar} ancho={560}>
      <input autoFocus className="entrada-grande" value={q} placeholder="Folio o nombre del cliente"
        onChange={(e) => { setQ(e.target.value); setMarcado(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setMarcado((m) => Math.min(m + 1, lista.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(m - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); elegir(lista[marcado]); }
        }} />
      <ul className="lista-clientes">
        {lista.map((c, i) => (
          <li key={c.id} className={i === marcado ? "marcado" : ""} onClick={() => elegir(c)}>
            <span className="avatar">{c.nombre[0]?.toUpperCase()}</span>
            <span className="folio">{c.folio}</span>
            <span className="nombre">{c.nombre}{c.credito && <small> crédito</small>}</span>
            <span className="num">{pesos(saldoDe(c.id))}</span>
          </li>
        ))}
        {lista.length === 0 && <li className="tenue">No hay clientes con ese nombre.</li>}
      </ul>
      <div className="acciones">
        {actual && <button className="secundario" onClick={() => { onElegir(undefined); onCerrar(); }}>Quitar cliente</button>}
        <button className="secundario" onClick={() => setNuevo(true)}>+ Nuevo cliente</button>
      </div>
    </Modal>
  );
}

function ClienteRapido({ nombreInicial, onListo }: { nombreInicial: string; onListo: (id: string) => void }) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [telefono, setTelefono] = useState("");
  const [credito, setCredito] = useState(true);
  const [error, setError] = useState("");
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const r = guardarCliente({ nombre, telefono, email: "", domicilio: "", notas: "", credito, limite: 0 });
      if (r.ok) onListo(r.cliente.id); else setError(r.error);
    }}>
      <label className="campo">Nombre<input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
      <label className="campo">Teléfono<input value={telefono} onChange={(e) => setTelefono(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={credito} onChange={(e) => setCredito(e.target.checked)} /> Tiene crédito autorizado</label>
      {error && <p className="alerta">{error}</p>}
      <div className="acciones"><button className="primario">Guardar y asignar</button></div>
    </form>
  );
}
