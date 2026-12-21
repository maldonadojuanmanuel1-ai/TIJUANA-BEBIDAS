"use client";
import { Fragment, useMemo, useState } from "react";
import { anularVenta, devolverProductos, useDatos } from "@/lib/datos";
import { leerNumero, pesos, redondear } from "@/lib/dinero";
import { armarDevolucion, devuelto, quedaAlgo, totalDevuelto } from "@/lib/devoluciones";
import { Modal } from "@/components/Modal";
import { MEDIOS_PAGO, type MedioPago, type Venta } from "@/lib/tipos";

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const diaLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Ventas() {
  const { ventas } = useDatos();
  const [dia, setDia] = useState(hoyLocal);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [devolviendo, setDevolviendo] = useState<Venta | null>(null);

  const delDia = useMemo(() => ventas.filter((v) => diaLocal(v.fecha) === dia).reverse(), [ventas, dia]);
  const validas = delDia.filter((v) => !v.anulada);
  const total = redondear(validas.reduce((s, v) => s + v.total - totalDevuelto(v), 0));
  const costo = redondear(validas.reduce((s, v) => s + v.items.reduce((c, it) => c + it.costoUnit * (it.cantidad - devuelto(v, it.productoId)), 0), 0));
  const porMedio = MEDIOS_PAGO.map((m) => {
    const monto = validas.reduce((s, v) => {
      const pagos = v.pagos.filter((p) => p.medio === m.id).reduce((a, p) => a + p.monto, 0);
      const devs = (v.devoluciones ?? []).filter((d) => d.medio === m.id).reduce((a, d) => a + d.monto, 0);
      return s + pagos - (m.id === "efectivo" ? v.vuelto : 0) - devs;
    }, 0);
    return { ...m, monto: redondear(monto) };
  }).filter((m) => m.monto !== 0);

  return (
    <div className="pagina">
      <div className="encabezado">
        <h1>Ventas del día y devoluciones</h1>
        <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
      </div>
      <div className="tarjetas">
        <div className="tarjeta"><span>Vendido</span><b>{pesos(total)}</b></div>
        <div className="tarjeta"><span>Ventas</span><b>{validas.length}</b></div>
        <div className="tarjeta"><span>Ticket promedio</span><b>{pesos(validas.length ? total / validas.length : 0)}</b></div>
        <div className="tarjeta"><span>Ganancia estimada</span><b>{pesos(total - costo)}</b></div>
      </div>
      {porMedio.length > 0 && (
        <>
          <h2>Por medio de pago</h2>
          <div className="tarjetas">
            {porMedio.map((m) => <div className="tarjeta chica" key={m.id}><span>{m.nombre}</span><b>{pesos(m.monto)}</b></div>)}
          </div>
        </>
      )}
      <h2>Detalle</h2>
      {delDia.length === 0 && <p className="vacio">No hay ventas este día.</p>}
      <table className="tabla">
        <tbody>
          {delDia.map((v) => (
            <Fragment key={v.id}>
              <tr className={v.anulada ? "inactivo" : ""} onClick={() => setAbierta(abierta === v.id ? null : v.id)}>
                <td>#{v.numero}</td>
                <td>{new Date(v.fecha).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}</td>
                <td>{v.items.length} productos</td>
                <td>{v.pagos.map((p) => MEDIOS_PAGO.find((m) => m.id === p.medio)?.nombre).join(" + ")}</td>
                <td className="num"><b>{pesos(v.total)}</b>{v.anulada && " (anulada)"}{totalDevuelto(v) > 0 && <small className="tenue"> devuelto −{pesos(totalDevuelto(v))}</small>}</td>
              </tr>
              {abierta === v.id && (
                <tr className="detalle-venta">
                  <td colSpan={5}>
                    <ul>
                      {v.items.map((it) => <li key={it.productoId}>{it.cantidad} × {it.nombre} — {pesos(it.precioUnit)}{it.descuento ? ` (desc. ${it.descuento.tipo === "%" ? it.descuento.valor + "%" : pesos(it.descuento.valor)})` : ""}{devuelto(v, it.productoId) > 0 && <b className="alerta"> · devueltos {devuelto(v, it.productoId)}</b>}</li>)}
                    </ul>
                    {(v.devoluciones ?? []).map((d) => (
                      <p key={d.id} className="tenue">Devolución {new Date(d.fecha).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}: {d.items.map((i) => `${i.cantidad} × ${i.nombre}`).join(", ")} · {pesos(d.monto)} en {MEDIOS_PAGO.find((m) => m.id === d.medio)?.nombre}{d.nota && ` · ${d.nota}`}</p>
                    ))}
                    {!v.anulada && quedaAlgo(v) && <button className="secundario" onClick={() => setDevolviendo(v)}>Devolver productos</button>}{" "}
                    {v.descuentoGeneral && <p>Descuento general: {v.descuentoGeneral.tipo === "%" ? `${v.descuentoGeneral.valor}%` : pesos(v.descuentoGeneral.valor)}</p>}
                    {!v.anulada && !(v.devoluciones ?? []).length && (
                      <button className="peligro" onClick={() => { if (window.confirm(`¿Anular la venta #${v.numero}? El stock vuelve al inventario.`)) anularVenta(v.id); }}>
                        Anular venta
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {devolviendo && <DevolucionModal venta={devolviendo} onCerrar={() => setDevolviendo(null)} />}
    </div>
  );
}

// Devolución parcial: se elige cuántas unidades de cada producto vuelven.
function DevolucionModal({ venta, onCerrar }: { venta: Venta; onCerrar: () => void }) {
  const [cant, setCant] = useState<Record<string, string>>({});
  const medios = [...new Set(venta.pagos.map((p) => p.medio))];
  const [medio, setMedio] = useState<MedioPago>(medios.includes("credito") ? "credito" : medios.includes("efectivo") ? "efectivo" : medios[0]);
  const [nota, setNota] = useState("");
  const pedido = Object.fromEntries(Object.entries(cant).map(([k, x]) => [k, leerNumero(x)]));
  const items = armarDevolucion(venta, pedido);
  const monto = redondear(items.reduce((s, i) => s + i.monto, 0));
  return (
    <Modal titulo={`Devolver productos de la venta #${venta.numero}`} onCerrar={onCerrar} ancho={620}>
      <form onSubmit={(e) => { e.preventDefault(); if (items.length && devolverProductos(venta.id, pedido, medio, nota)) onCerrar(); }}>
        <table className="tabla resumen">
          <thead><tr><th>Producto</th><th className="num">Vendidos</th><th className="num">Ya devueltos</th><th className="num">Devolver</th></tr></thead>
          <tbody>{venta.items.map((it, i) => {
            const queda = it.cantidad - devuelto(venta, it.productoId);
            return (
              <tr key={it.productoId}>
                <td>{it.nombre}</td><td className="num">{it.cantidad}</td><td className="num">{devuelto(venta, it.productoId) || ""}</td>
                <td className="num" style={{ width: 110 }}>
                  {queda > 0 ? <input autoFocus={i === 0} inputMode="numeric" placeholder="0" value={cant[it.productoId] ?? ""}
                    onChange={(e) => setCant({ ...cant, [it.productoId]: e.target.value })} /> : "—"}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
        <div className="formulario" style={{ marginTop: 12 }}>
          <label>Se devuelve la plata en<select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
            {MEDIOS_PAGO.filter((m) => m.id !== "credito" || venta.clienteId).map((m) => <option key={m.id} value={m.id}>{m.id === "credito" ? "Se descuenta de la cuenta del cliente" : m.nombre}</option>)}
          </select></label>
          <label>Motivo<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: botella rota, cambio" /></label>
        </div>
        <p className="resumen-desc">A devolver: <b>{pesos(monto)}</b>{medio === "efectivo" && monto > 0 && " (sale de la caja y se descuenta en el corte)"}</p>
        <p className="tenue">Los productos vuelven al stock. El monto incluye los descuentos que tuvo la venta.</p>
        <div className="acciones">
          <button type="button" className="secundario" onClick={() => setCant(Object.fromEntries(venta.items.map((it) => [it.productoId, String(it.cantidad - devuelto(venta, it.productoId))])))}>Devolver todo</button>
          <button className="primario" disabled={!items.length}>Confirmar devolución</button>
        </div>
      </form>
    </Modal>
  );
}
