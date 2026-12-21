"use client";
import { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";
import { pesos, leerNumero, redondear } from "@/lib/dinero";
import { calcularCobro } from "@/lib/venta";
import { MEDIOS_PAGO, type MedioPago, type Pago } from "@/lib/tipos";

type Fila = { medio: MedioPago; monto: string };

export type ClienteCobro = { nombre: string; credito: boolean; disponible: number | null } | null;

export function CobrarModal({ total, cliente, onConfirmar, onCerrar }: {
  total: number; cliente: ClienteCobro; onConfirmar: (pagos: Pago[], vuelto: number) => void; onCerrar: () => void;
}) {
  const [filas, setFilas] = useState<Fila[]>([{ medio: "efectivo", monto: String(total) }]);
  const pagos: Pago[] = filas.map((f) => ({ medio: f.medio, monto: leerNumero(f.monto) }));
  const cobro = calcularCobro(total, pagos);
  const mixto = filas.length > 1;

  const monto = useRef<HTMLInputElement>(null);
  // Después de elegir el medio, el foco vuelve al monto para que Enter confirme.
  const elegirMedio = (medio: MedioPago) => {
    if (!mixto) setFilas([{ medio, monto: String(total) }]);
    setTimeout(() => monto.current?.select(), 0);
  };
  const agregarMedio = () => {
    const usados = new Set(filas.map((f) => f.medio));
    const libre = MEDIOS_PAGO.find((m) => !usados.has(m.id))?.id ?? "efectivo";
    setFilas([...filas, { medio: libre, monto: String(cobro.falta) }]);
  };
  const aCredito = redondear(pagos.filter((p) => p.medio === "credito").reduce((a, p) => a + p.monto, 0));
  const errorCredito = aCredito <= 0 ? ""
    : !cliente ? "Para cobrar a crédito asigná un cliente al ticket."
    : !cliente.credito ? `${cliente.nombre} no tiene crédito autorizado.`
    : cliente.disponible !== null && aCredito > cliente.disponible ? `Supera el límite de crédito de ${cliente.nombre} (disponible ${pesos(cliente.disponible)}).`
    : "";
  const puede = cobro.valido && !errorCredito;
  const confirmar = () => { if (puede) onConfirmar(pagos, cobro.vuelto); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const enInput = (e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "SELECT";
      if (!mixto && !enInput) {
        const m = MEDIOS_PAGO.find((x) => x.atajo === e.key);
        if (m) { e.preventDefault(); elegirMedio(m.id); }
      }
      if (e.key === "F12") { e.preventDefault(); confirmar(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <Modal titulo="Cobrar" onCerrar={onCerrar} ancho={560}>
      <div className="cobro-total">{pesos(total)}</div>
      {cliente && <p className="tenue centrado">Cliente: <b>{cliente.nombre}</b>{cliente.credito && cliente.disponible !== null && ` · crédito disponible ${pesos(cliente.disponible)}`}</p>}
      {!mixto && (
        <div className="medios">
          {MEDIOS_PAGO.map((m) => (
            <button key={m.id} type="button" className={filas[0].medio === m.id ? "activo" : ""} onClick={() => elegirMedio(m.id)}>
              <span className="atajo">{m.atajo}</span>{m.nombre}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); confirmar(); }}>
        {filas.map((f, i) => (
          <div className="fila-pago" key={i}>
            {mixto ? (
              <select value={f.medio} onChange={(e) => setFilas(filas.map((x, j) => (j === i ? { ...x, medio: e.target.value as MedioPago } : x)))}>
                {MEDIOS_PAGO.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            ) : (
              <label>{f.medio === "efectivo" ? "Paga con" : "Monto"}</label>
            )}
            <input ref={i === 0 ? monto : undefined} inputMode="decimal" autoFocus={i === filas.length - 1} value={f.monto}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setFilas(filas.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)))} />
            {mixto && (
              <button type="button" className="boton-icono" aria-label="Quitar"
                onClick={() => setFilas(filas.filter((_, j) => j !== i))}>✕</button>
            )}
          </div>
        ))}
        <button type="button" className="enlace" onClick={agregarMedio}>+ Pagar con otro medio (mixto)</button>

        <div className="cobro-estado">
          {cobro.falta > 0 && <span className="alerta">Faltan {pesos(cobro.falta)}</span>}
          {cobro.vuelto > 0 && <span className="vuelto">Vuelto: {pesos(cobro.vuelto)}</span>}
          {cobro.falta === 0 && redondear(cobro.pagado - total) > cobro.vuelto && (
            <span className="alerta">Sobra plata en un medio que no es efectivo</span>
          )}
          {errorCredito && <span className="alerta">{errorCredito}</span>}
        </div>
        <div className="acciones">
          <button type="button" className="secundario" onClick={onCerrar}>Volver (Esc)</button>
          <button type="submit" className="primario grande" disabled={!puede}>Confirmar cobro (Enter)</button>
        </div>
      </form>
    </Modal>
  );
}
