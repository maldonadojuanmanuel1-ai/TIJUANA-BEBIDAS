"use client";
// Ticket para imprimir (Reimprimir último ticket).
import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useDatos } from "@/lib/datos";
import { pesos } from "@/lib/dinero";
import { subtotalItem } from "@/lib/venta";
import { MEDIOS_PAGO } from "@/lib/tipos";

function Ticket() {
  const n = Number(useSearchParams().get("n"));
  const { ventas, clientes } = useDatos();
  const v = ventas.find((x) => x.numero === n);
  useEffect(() => { if (v) setTimeout(() => window.print(), 300); }, [v]);
  if (!v) return <p className="vacio">No encontré el ticket #{n}.</p>;
  const cliente = clientes.find((c) => c.id === v.clienteId);
  return (
    <div className="ticket-impreso">
      <h2>Tijuana Bebidas</h2>
      <p>Ticket #{v.numero} · {new Date(v.fecha).toLocaleString("es-AR")}</p>
      {cliente && <p>Cliente: {cliente.nombre}</p>}
      {v.anulada && <p><b>ANULADO</b></p>}
      <table>
        <tbody>
          {v.items.map((it) => (
            <tr key={it.productoId}><td>{it.cantidad} × {it.nombre}</td><td className="num">{pesos(subtotalItem(it))}</td></tr>
          ))}
        </tbody>
      </table>
      {v.total !== v.subtotal && <p className="num">Descuento: −{pesos(v.subtotal - v.total)}</p>}
      <p className="num"><b>TOTAL {pesos(v.total)}</b></p>
      {v.pagos.map((p, i) => <p key={i} className="num">{MEDIOS_PAGO.find((m) => m.id === p.medio)?.nombre}: {pesos(p.monto)}</p>)}
      {v.vuelto > 0 && <p className="num">Cambio: {pesos(v.vuelto)}</p>}
      <p>¡Gracias por su compra!</p>
      <button className="no-imprimir" onClick={() => window.print()}>Imprimir</button>
    </div>
  );
}

export default function PaginaTicket() {
  return <Suspense><Ticket /></Suspense>;
}
