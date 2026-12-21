"use client";
// Corte de caja, como en Eleventa: lo vendido en el turno, entradas y salidas,
// el efectivo que tendría que haber y lo que se contó.
import { Fragment, useMemo, useState } from "react";
import { fijarFondo, hacerCorte, turnoActual, useDatos } from "@/lib/datos";
import { resumenTurno } from "@/lib/caja";
import { leerNumero, pesos } from "@/lib/dinero";
import { lineasDeVentas, agrupar } from "@/lib/reportes";
import { MEDIOS_PAGO } from "@/lib/tipos";

const hora = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Corte() {
  const datos = useDatos();
  const turno = turnoActual(datos);
  const [vista, setVista] = useState<"cajero" | "dia">("cajero");
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const desde = vista === "cajero" ? turno.desde : new Date(hoy.getTime() - 1).toISOString();
  const r = useMemo(
    () => resumenTurno(datos.ventas, datos.caja, desde, new Date(Date.now() + 1000).toISOString(), vista === "cajero" ? turno.fondoInicial : 0, datos.abonos),
    [datos.ventas, datos.caja, datos.abonos, desde, turno.fondoInicial, vista],
  );
  const porId = useMemo(() => new Map(datos.productos.map((p) => [p.id, p])), [datos.productos]);
  const deptos = useMemo(() => agrupar(lineasDeVentas(r.ventas, porId), (l) => l.departamento).sort((a, b) => b.total - a.total), [r.ventas, porId]);
  const nombreCliente = (id?: string) => datos.clientes.find((c) => c.id === id)?.nombre ?? "?";
  const porCliente = useMemo(() => {
    const m = new Map<string, { total: number; ganancia: number }>();
    for (const v of r.ventas) if (v.clienteId) {
      const g = m.get(v.clienteId) ?? { total: 0, ganancia: 0 };
      g.total += v.total; g.ganancia += v.total - v.items.reduce((s, it) => s + it.costoUnit * it.cantidad, 0);
      m.set(v.clienteId, g);
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  }, [r.ventas]);
  const [contado, setContado] = useState("");
  const [queda, setQueda] = useState("");
  const [nota, setNota] = useState("");
  const [editFondo, setEditFondo] = useState<string | null>(null);
  const [verCorte, setVerCorte] = useState<string | null>(null);
  const c = leerNumero(contado);
  const dif = contado ? c - r.efectivoEsperado : 0;

  const cortar = () => {
    if (!contado) return;
    if (!window.confirm(`¿Hacer el corte #${turno.numero}? Quedan ${pesos(Math.min(leerNumero(queda), c))} de fondo para el próximo turno.`)) return;
    hacerCorte(c, leerNumero(queda), nota);
    setContado(""); setQueda(""); setNota("");
  };

  return (
    <div className="pagina">
      <div className="encabezado">
        <h1>Corte <small>{vista === "cajero" ? `Turno #${turno.numero} · desde ${datos.cortes.length ? hora(turno.desde) : "el inicio"}` : `Día ${new Date().toLocaleDateString("es-AR")}, todos los turnos`}</small></h1>
        <div className="botones">
          <button className={vista === "cajero" ? "primario" : ""} onClick={() => setVista("cajero")}>Corte de cajero</button>
          <button className={vista === "dia" ? "primario" : ""} onClick={() => setVista("dia")}>Corte del día</button>
          <button onClick={() => window.print()}>Imprimir</button>
        </div>
      </div>

      <div className="corte">
        <section>
          <div className="tarjetas">
            <div className="tarjeta"><span>Ventas del turno</span><b>{pesos(r.neto)}</b><small>{r.cantidad} tickets{r.devolucionesTotal > 0 && ` · devoluciones −${pesos(r.devolucionesTotal)}`}</small></div>
            <div className="tarjeta"><span>Ganancia estimada</span><b>{pesos(r.ganancia)}</b><small>{r.neto > 0 ? `${Math.round((r.ganancia / r.neto) * 100)}% de margen` : ""}</small></div>
          </div>

          <h2>Dinero en caja</h2>
          <table className="tabla resumen">
            <tbody>
              {vista === "cajero" && <tr><td>Fondo de caja</td><td className="num">
                {editFondo === null
                  ? <>{pesos(turno.fondoInicial)} <button className="enlace" onClick={() => setEditFondo(String(turno.fondoInicial))}>cambiar</button></>
                  : <form className="con-boton" onSubmit={(e) => { e.preventDefault(); fijarFondo(leerNumero(editFondo)); setEditFondo(null); }}>
                      <input autoFocus inputMode="decimal" value={editFondo} onChange={(e) => setEditFondo(e.target.value)} /><button className="primario">OK</button>
                    </form>}
              </td></tr>}
              <tr><td>+ Ventas en efectivo (menos vuelto)</td><td className="num">{pesos(r.efectivoVentas)}</td></tr>
              <tr><td>+ Abonos de clientes en efectivo</td><td className="num">{pesos(r.abonosEfectivo)}</td></tr>
              <tr><td>+ Entradas</td><td className="num">{pesos(r.entradas)}</td></tr>
              <tr><td>− Salidas</td><td className="num">{pesos(r.salidas)}</td></tr>
              <tr><td>− Devoluciones en efectivo</td><td className="num">{pesos(r.devolucionesEfectivo)}</td></tr>
              <tr className="total-fila"><td>= Efectivo que tiene que haber</td><td className="num">{pesos(r.efectivoEsperado)}</td></tr>
            </tbody>
          </table>

          <h2>Ventas por forma de pago</h2>
          <table className="tabla resumen">
            <tbody>
              {MEDIOS_PAGO.map((m) => <tr key={m.id}><td>{m.nombre}</td><td className="num">{pesos(r.porMedio[m.id] ?? 0)}</td></tr>)}
              <tr><td>− Devoluciones de ventas</td><td className="num">{pesos(r.devolucionesTotal)}</td></tr>
              <tr className="total-fila"><td>Total</td><td className="num">{pesos(r.neto)}</td></tr>
            </tbody>
          </table>

          <h2>Ventas por departamento</h2>
          {deptos.length === 0 ? <p className="tenue">No se registró ninguna venta.</p> : (
            <table className="tabla resumen"><tbody>{deptos.map((d) => <tr key={d.clave}><td>{d.clave}</td><td className="num tenue">{d.unidades} u.</td><td className="num">{pesos(d.total)}</td></tr>)}</tbody></table>
          )}

          <h2>Pagos de créditos</h2>
          {r.abonos.length === 0 ? <p className="tenue">No se recibieron pagos de créditos.</p> : (
            <table className="tabla resumen"><tbody>{r.abonos.map((a) => (
              <tr key={a.id}><td>{hora(a.fecha)}</td><td>{nombreCliente(a.clienteId)}</td><td>{MEDIOS_PAGO.find((m) => m.id === a.medio)?.nombre}</td><td className="num">{pesos(a.monto)}</td></tr>
            ))}<tr className="total-fila"><td colSpan={3}>Total</td><td className="num">{pesos(r.abonosTotal)}</td></tr></tbody></table>
          )}

          {porCliente.length > 0 && (
            <>
              <h2>Clientes con más ventas</h2>
              <table className="tabla resumen"><tbody>{porCliente.map(([id, g]) => (
                <tr key={id}><td>{nombreCliente(id)}</td><td className="num">{pesos(g.total)}</td><td className="num tenue">ganancia {pesos(g.ganancia)}</td></tr>
              ))}</tbody></table>
            </>
          )}

          {r.devoluciones.length > 0 && (
            <>
              <h2>Devoluciones</h2>
              <table className="tabla resumen"><tbody>{r.devoluciones.map((d) => (
                <tr key={d.id}><td>{hora(d.fecha)}</td><td>Venta #{d.venta.numero}: {d.items.map((i) => `${i.cantidad} × ${i.nombre}`).join(", ")}</td>
                  <td>{MEDIOS_PAGO.find((m) => m.id === d.medio)?.nombre}</td><td className="num">−{pesos(d.monto)}</td></tr>
              ))}</tbody></table>
            </>
          )}

          {r.movimientos.length > 0 && (
            <>
              <h2>Entradas y salidas</h2>
              <table className="tabla resumen">
                <tbody>
                  {r.movimientos.map((m) => (
                    <tr key={m.id}><td>{hora(m.fecha)}</td><td>{m.tipo === "entrada" ? "Entrada" : "Salida"}{m.concepto && ` · ${m.concepto}`}</td>
                      <td className="num">{m.tipo === "salida" ? "−" : ""}{pesos(m.monto)}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>

        {vista === "cajero" && <aside className="panel">
          <h2>Cerrar turno</h2>
          <form onSubmit={(e) => { e.preventDefault(); cortar(); }}>
            <label className="campo">Efectivo contado en la caja
              <input className="entrada-grande" inputMode="decimal" value={contado} onChange={(e) => setContado(e.target.value)} placeholder="0" />
            </label>
            {contado && (
              <p className={Math.abs(dif) < 1 ? "vuelto" : "alerta"}>
                {Math.abs(dif) < 1 ? "La caja cierra justo." : dif > 0 ? `Sobran ${pesos(dif)}` : `Faltan ${pesos(-dif)}`}
              </p>
            )}
            <label className="campo">Dejo en caja para el próximo turno
              <input inputMode="decimal" value={queda} onChange={(e) => setQueda(e.target.value)} placeholder="0" />
            </label>
            {contado && <p className="tenue">Retiro: {pesos(Math.max(c - leerNumero(queda), 0))}</p>}
            <label className="campo">Nota<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" /></label>
            <button className="primario grande" disabled={!contado}>Hacer corte y cerrar turno</button>
          </form>
        </aside>}
      </div>

      <h2>Historial de cortes</h2>
      {datos.cortes.length === 0 && <p className="vacio">Todavía no hay cortes.</p>}
      {datos.cortes.length > 0 && (
        <table className="tabla">
          <thead><tr><th>#</th><th>Desde</th><th>Hasta</th><th className="num">Ventas</th><th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferencia</th><th className="num">Retiro</th></tr></thead>
          <tbody>
            {[...datos.cortes].reverse().map((k) => (
              <Fragment key={k.id}>
                <tr onClick={() => setVerCorte(verCorte === k.id ? null : k.id)}>
                  <td>{k.numero}</td><td>{k.numero === 1 ? "inicio" : hora(k.desde)}</td><td>{hora(k.hasta)}</td>
                  <td className="num">{pesos(k.ventas)}</td><td className="num">{pesos(k.efectivoEsperado)}</td><td className="num">{pesos(k.efectivoContado)}</td>
                  <td className={`num ${Math.abs(k.diferencia) >= 1 ? "bajo" : ""}`}>{pesos(k.diferencia)}</td><td className="num">{pesos(k.retiro)}</td>
                </tr>
                {verCorte === k.id && (
                  <tr className="detalle-venta"><td colSpan={8}>
                    {MEDIOS_PAGO.filter((m) => k.porMedio[m.id]).map((m) => `${m.nombre}: ${pesos(k.porMedio[m.id]!)}`).join(" · ")}
                    {" · "}Entradas {pesos(k.entradas)} · Salidas {pesos(k.salidas)} · Fondo {pesos(k.fondoInicial)} · Quedó {pesos(k.quedaEnCaja)}
                    {k.nota && <> · Nota: {k.nota}</>}
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
