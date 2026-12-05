"use client";
import { Fragment, useMemo, useState } from "react";
import { anularVenta, useDatos } from "@/lib/datos";
import { pesos, redondear } from "@/lib/dinero";
import { MEDIOS_PAGO } from "@/lib/tipos";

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

  const delDia = useMemo(() => ventas.filter((v) => diaLocal(v.fecha) === dia).reverse(), [ventas, dia]);
  const validas = delDia.filter((v) => !v.anulada);
  const total = redondear(validas.reduce((s, v) => s + v.total, 0));
  const costo = redondear(validas.reduce((s, v) => s + v.items.reduce((c, it) => c + it.costoUnit * it.cantidad, 0), 0));
  const porMedio = MEDIOS_PAGO.map((m) => {
    const monto = validas.reduce((s, v) => {
      const pagos = v.pagos.filter((p) => p.medio === m.id).reduce((a, p) => a + p.monto, 0);
      return s + pagos - (m.id === "efectivo" ? v.vuelto : 0);
    }, 0);
    return { ...m, monto: redondear(monto) };
  }).filter((m) => m.monto !== 0);

  return (
    <div className="pagina">
      <div className="encabezado">
        <h1>Ventas del día</h1>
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
                <td className="num"><b>{pesos(v.total)}</b>{v.anulada && " (anulada)"}</td>
              </tr>
              {abierta === v.id && (
                <tr className="detalle-venta">
                  <td colSpan={5}>
                    <ul>
                      {v.items.map((it) => <li key={it.productoId}>{it.cantidad} × {it.nombre} — {pesos(it.precioUnit)}{it.descuento ? ` (desc. ${it.descuento.tipo === "%" ? it.descuento.valor + "%" : pesos(it.descuento.valor)})` : ""}</li>)}
                    </ul>
                    {v.descuentoGeneral && <p>Descuento general: {v.descuentoGeneral.tipo === "%" ? `${v.descuentoGeneral.valor}%` : pesos(v.descuentoGeneral.valor)}</p>}
                    {!v.anulada && (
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
    </div>
  );
}
