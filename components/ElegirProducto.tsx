"use client";
// Campo para elegir un producto escaneando el código o escribiendo el nombre.
import { useMemo, useState } from "react";
import { buscarProductos } from "@/lib/buscar";
import { buscarPorCodigo } from "@/lib/datos";
import { esKit } from "@/lib/kits";
import type { Producto } from "@/lib/tipos";

export function ElegirProducto({ productos, onElegir, autoFocus }: { productos: Producto[]; onElegir: (p: Producto) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [marcado, setMarcado] = useState(0);
  const fisicos = useMemo(() => productos.filter((p) => !esKit(p)), [productos]);
  const lista = useMemo(() => buscarProductos(fisicos, q), [fisicos, q]);
  const elegir = (p?: Producto) => { if (p) { onElegir(p); setQ(""); setMarcado(0); } };
  return (
    <div className="buscador">
      <input autoFocus={autoFocus} value={q} placeholder="Escaneá o escribí el producto"
        onChange={(e) => { setQ(e.target.value); setMarcado(0); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); const x = buscarPorCodigo(q); elegir(x && !esKit(x) ? x : lista[marcado]); }
          if (e.key === "ArrowDown") { e.preventDefault(); setMarcado((m) => Math.min(m + 1, lista.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(m - 1, 0)); }
        }} />
      {lista.length > 0 && (
        <ul className="sugerencias">
          {lista.map((p, i) => (
            <li key={p.id} className={i === marcado ? "marcado" : ""} onMouseDown={(e) => { e.preventDefault(); elegir(p); }}>
              <span><b>{p.nombre}</b><small>{p.codigo} · stock {p.stock}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
