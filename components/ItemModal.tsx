"use client";
import { useRef, useState } from "react";
import { Modal } from "./Modal";
import { pesos, leerNumero } from "@/lib/dinero";
import { brutoItem, montoDescuento } from "@/lib/venta";
import type { Descuento, ItemVenta } from "@/lib/tipos";

export function ItemModal({ item, onGuardar, onQuitar, onCerrar }: {
  item: ItemVenta; onGuardar: (it: ItemVenta) => void; onQuitar: () => void; onCerrar: () => void;
}) {
  const [cantidad, setCantidad] = useState(String(item.cantidad));
  const [tipo, setTipo] = useState<"%" | "$">(item.descuento?.tipo ?? "%");
  const [valor, setValor] = useState(item.descuento ? String(item.descuento.valor) : "");
  const entradaDesc = useRef<HTMLInputElement>(null);
  const cambiarTipo = (t: "%" | "$") => { setTipo(t); entradaDesc.current?.focus(); };
  const cant = Math.max(leerNumero(cantidad), 0);
  const nuevo: ItemVenta = { ...item, cantidad: cant || 1 };
  const d: Descuento | null = leerNumero(valor) > 0 ? { tipo, valor: leerNumero(valor) } : null;
  const bruto = brutoItem(nuevo);
  const desc = montoDescuento(bruto, d);
  const guardar = () => { onGuardar({ ...nuevo, descuento: d }); onCerrar(); };

  return (
    <Modal titulo={item.nombre} onCerrar={onCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        <p className="tenue">Precio unitario: {pesos(item.precioUnit)}</p>
        <label className="campo">Cantidad
          <div className="cantidad">
            <button type="button" onClick={() => setCantidad(String(Math.max(cant - 1, 1)))}>−</button>
            <input inputMode="numeric" value={cantidad} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setCantidad(e.target.value)} />
            <button type="button" onClick={() => setCantidad(String(cant + 1))}>+</button>
          </div>
        </label>
        <label className="campo">Descuento en este producto
          <div className="segmentos">
            <button type="button" className={tipo === "%" ? "activo" : ""} onClick={() => cambiarTipo("%")}>%</button>
            <button type="button" className={tipo === "$" ? "activo" : ""} onClick={() => cambiarTipo("$")}>$</button>
            <input ref={entradaDesc} inputMode="decimal" value={valor} placeholder="0" onChange={(e) => setValor(e.target.value)} />
          </div>
        </label>
        <div className="rapidos">
          {[5, 10, 15].map((p) => (
            <button type="button" key={p} onClick={() => { setTipo("%"); setValor(String(p)); }}>{p}%</button>
          ))}
          <button type="button" onClick={() => setValor("")}>Sin descuento</button>
        </div>
        <p className="resumen-desc">Subtotal: <b>{pesos(bruto - desc)}</b>{desc > 0 && <> (ahorra {pesos(desc)})</>}</p>
        <div className="acciones">
          <button type="button" className="peligro" onClick={() => { onQuitar(); onCerrar(); }}>Quitar de la venta</button>
          <button type="submit" className="primario">Listo</button>
        </div>
      </form>
    </Modal>
  );
}
