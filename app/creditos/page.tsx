"use client";
// Crédito a clientes (fiado): estado de cuenta con abonos y reporte de saldos.
import { useMemo, useState } from "react";
import Link from "next/link";
import { registrarAbono, saldo, useDatos } from "@/lib/datos";
import { leerNumero, pesos } from "@/lib/dinero";
import { normalizar } from "@/lib/importar";
import { MEDIOS_PAGO, type MedioPago } from "@/lib/tipos";

const fecha = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Creditos() {
  const datos = useDatos();
  const [seccion, setSeccion] = useState<"estado" | "saldos">("estado");
  const [q, setQ] = useState("");
  const [elegido, setElegido] = useState<string | null>(null);
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState<MedioPago>("efectivo");
  const [nota, setNota] = useState("");
  const conCredito = datos.clientes.filter((c) => c.activo && (c.credito || saldo(datos, c.id) !== 0));
  const lista = conCredito.filter((c) => !q.trim() || normalizar(`${c.folio} ${c.nombre}`).includes(normalizar(q)));
  const cliente = datos.clientes.find((c) => c.id === elegido);

  // Movimientos de la cuenta con saldo acumulado.
  const movs = useMemo(() => {
    if (!cliente) return [];
    const m = [
      ...datos.ventas.filter((v) => !v.anulada && v.clienteId === cliente.id && v.pagos.some((p) => p.medio === "credito"))
        .map((v) => ({ id: v.id, fecha: v.fecha, concepto: `Venta #${v.numero} (${v.items.length} productos)`, cargo: v.pagos.filter((p) => p.medio === "credito").reduce((s, p) => s + p.monto, 0), abono: 0 })),
      ...(cliente.saldoInicial ? [{ id: "inicial", fecha: "", concepto: "Saldo que traía de Eleventa", cargo: cliente.saldoInicial, abono: 0 }] : []),
      ...datos.ventas.filter((v) => !v.anulada && v.clienteId === cliente.id).flatMap((v) => (v.devoluciones ?? []).filter((d) => d.medio === "credito")
        .map((d) => ({ id: d.id, fecha: d.fecha, concepto: `Devolución de la venta #${v.numero}`, cargo: 0, abono: d.monto }))),
      ...datos.abonos.filter((a) => a.clienteId === cliente.id)
        .map((a) => ({ id: a.id, fecha: a.fecha, concepto: `Abono en ${MEDIOS_PAGO.find((x) => x.id === a.medio)?.nombre}${a.nota ? ` · ${a.nota}` : ""}`, cargo: 0, abono: a.monto })),
    ].sort((a, b) => a.fecha.localeCompare(b.fecha));
    let s = 0;
    return m.map((x) => ({ ...x, saldo: (s += x.cargo - x.abono) }));
  }, [datos.ventas, datos.abonos, cliente]);
  const deuda = cliente ? saldo(datos, cliente.id) : 0;

  const saldos = conCredito.map((c) => ({ c, s: saldo(datos, c.id), ultimo: datos.abonos.filter((a) => a.clienteId === c.id).at(-1)?.fecha })).filter((x) => x.s !== 0).sort((a, b) => b.s - a.s);

  return (
    <div className="pagina">
      <div className="encabezado"><h1>Crédito a clientes</h1></div>
      <div className="pestanas">
        <button className={seccion === "estado" ? "activo" : ""} onClick={() => setSeccion("estado")}>Estado de cuenta</button>
        <button className={seccion === "saldos" ? "activo" : ""} onClick={() => setSeccion("saldos")}>Reporte de saldos</button>
      </div>

      {seccion === "estado" && (
        <div className="maestro-detalle">
          <aside className="maestro">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Folio o nombre del cliente" />
            <ul className="lista-clientes">
              {lista.map((c) => (
                <li key={c.id} className={c.id === elegido ? "marcado" : ""} onClick={() => setElegido(c.id)}>
                  <span className="avatar">{c.nombre[0]?.toUpperCase()}</span><span className="folio">{c.folio}</span>
                  <span className="nombre">{c.nombre}</span><span className="num">{pesos(saldo(datos, c.id))}</span>
                </li>
              ))}
              {lista.length === 0 && <li className="tenue">No hay clientes con crédito. <Link href="/clientes">Cargá uno en Clientes</Link>.</li>}
            </ul>
          </aside>
          <section className="panel">
            {!cliente ? <p className="tenue">Elegí un cliente para ver su cuenta.</p> : (
              <>
                <h2>{cliente.nombre}</h2>
                <div className="tarjetas">
                  <div className="tarjeta"><span>Saldo actual</span><b className={deuda > 0 ? "bajo" : ""}>{pesos(deuda)}</b></div>
                  {cliente.limite > 0 && <div className="tarjeta"><span>Crédito disponible</span><b>{pesos(cliente.limite - deuda)}</b></div>}
                </div>
                <form className="abono" onSubmit={(e) => {
                  e.preventDefault();
                  const m = leerNumero(monto);
                  if (!(m > 0)) return;
                  registrarAbono(cliente.id, m, medio, nota);
                  setMonto(""); setNota("");
                }}>
                  <h3>Registrar abono</h3>
                  <div className="formulario">
                    <label>Monto<input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder={String(deuda)} /></label>
                    <label>Forma de pago<select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
                      {MEDIOS_PAGO.filter((m) => m.id !== "credito").map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                    </select></label>
                    <label className="ancho">Nota<input value={nota} onChange={(e) => setNota(e.target.value)} /></label>
                  </div>
                  <div className="acciones">
                    {deuda > 0 && <button type="button" className="secundario" onClick={() => setMonto(String(deuda))}>Liquidar todo ({pesos(deuda)})</button>}
                    <button className="primario" disabled={!(leerNumero(monto) > 0)}>Abonar</button>
                  </div>
                </form>
                <h3>Movimientos</h3>
                <table className="tabla">
                  <thead><tr><th>Fecha</th><th>Concepto</th><th className="num">Cargo</th><th className="num">Abono</th><th className="num">Saldo</th></tr></thead>
                  <tbody>{[...movs].reverse().map((m) => (
                    <tr key={m.id}><td>{m.fecha ? fecha(m.fecha) : "inicio"}</td><td>{m.concepto}</td><td className="num">{m.cargo ? pesos(m.cargo) : ""}</td><td className="num">{m.abono ? pesos(m.abono) : ""}</td><td className="num"><b>{pesos(m.saldo)}</b></td></tr>
                  ))}</tbody>
                </table>
                {movs.length === 0 && <p className="tenue">Sin movimientos.</p>}
              </>
            )}
          </section>
        </div>
      )}

      {seccion === "saldos" && (
        <>
          <div className="tarjetas">
            <div className="tarjeta"><span>Total a cobrar</span><b>{pesos(saldos.reduce((s, x) => s + x.s, 0))}</b></div>
            <div className="tarjeta"><span>Clientes con saldo</span><b>{saldos.length}</b></div>
          </div>
          <table className="tabla">
            <thead><tr><th>Folio</th><th>Cliente</th><th>Teléfono</th><th className="num">Límite</th><th>Último abono</th><th className="num">Saldo</th></tr></thead>
            <tbody>{saldos.map((x) => (
              <tr key={x.c.id} onClick={() => { setElegido(x.c.id); setSeccion("estado"); }}>
                <td>{x.c.folio}</td><td><b>{x.c.nombre}</b></td><td>{x.c.telefono}</td><td className="num">{x.c.limite ? pesos(x.c.limite) : "sin límite"}</td>
                <td>{x.ultimo ? fecha(x.ultimo) : "nunca"}</td><td className="num bajo">{pesos(x.s)}</td>
              </tr>
            ))}</tbody>
          </table>
          {saldos.length === 0 && <p className="vacio">Nadie debe nada.</p>}
        </>
      )}
    </div>
  );
}
