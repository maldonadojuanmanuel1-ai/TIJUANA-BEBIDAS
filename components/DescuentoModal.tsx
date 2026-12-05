"use client";
import { useRef, useState } from "react";
import { Modal } from "./Modal";
import { pesos, leerNumero } from "@/lib/dinero";
import { montoDescuento } from "@/lib/venta";
import type { Descuento } from "@/lib/tipos";

export function DescuentoModal({ titulo, base, actual, onAplicar, onCerrar }: {
  titulo: string; base: number; actual: Descuento | null;
  onAplicar: (d: Descuento | null) => void; onCerrar: () => void;
}) {
  const [tipo, setTipo] = useState<"%" | "$">(actual?.tipo ?? "%");
  const [valor, setValor] = useState(actual ? String(actual.valor) : "");
  const entrada = useRef<HTMLInputElement>(null);
  const cambiarTipo = (t: "%" | "$") => { setTipo(t); entrada.current?.focus(); };
  const d: Descuento = { tipo, valor: leerNumero(valor) };
  const monto = montoDescuento(base, d);
  const aplicar = (x: Descuento | null) => { onAplicar(x && x.valor > 0 ? x : null); onCerrar(); };

  return (
    <Modal titulo={titulo} onCerrar={onCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); aplicar(d); }}>
        <p className="tenue">Importe: {pesos(base)}</p>
        <div className="segmentos">
          <button type="button" className={tipo === "%" ? "activo" : ""} onClick={() => cambiarTipo("%")}>Porcentaje %</button>
          <button type="button" className={tipo === "$" ? "activo" : ""} onClick={() => cambiarTipo("$")}>Monto $</button>
        </div>
        <input ref={entrada} className="entrada-grande" autoFocus inputMode="decimal" value={valor}
          onChange={(e) => setValor(e.target.value)} placeholder={tipo === "%" ? "Ej: 10" : "Ej: 500"} />
        <div className="rapidos">
          {[5, 10, 15, 20].map((p) => (
            <button type="button" key={p} onClick={() => aplicar({ tipo: "%", valor: p })}>{p}%</button>
          ))}
        </div>
        <p className="resumen-desc">
          Descuento: <b>{pesos(monto)}</b> · Queda en <b>{pesos(base - monto)}</b>
        </p>
        <div className="acciones">
          {actual && <button type="button" className="secundario" onClick={() => aplicar(null)}>Quitar descuento</button>}
          <button type="submit" className="primario">Aplicar</button>
        </div>
      </form>
    </Modal>
  );
}
