"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useDatos, buscarPorCodigo, registrarVenta, cargarEjemplos } from "@/lib/datos";
import { buscarProductos, separarCantidad } from "@/lib/buscar";
import { calcularTotales, agregarItem, subtotalItem, brutoItem } from "@/lib/venta";
import { pesos } from "@/lib/dinero";
import { costoKit, stockKit } from "@/lib/kits";
import { CobrarModal } from "@/components/CobrarModal";
import { DescuentoModal } from "@/components/DescuentoModal";
import { ItemModal } from "@/components/ItemModal";
import { MEDIOS_PAGO, type Descuento, type ItemVenta, type Producto } from "@/lib/tipos";

type Aviso = { tipo: "ok" | "error"; texto: string } | null;

export default function PantallaVenta() {
  const { productos } = useDatos();
  const [items, setItems] = useState<ItemVenta[]>([]);
  const [general, setGeneral] = useState<Descuento | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [marcado, setMarcado] = useState(0);
  const [modal, setModal] = useState<null | "cobrar" | "general" | { item: number }>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const buscador = useRef<HTMLInputElement>(null);

  const t = calcularTotales(items, general);
  const { cantidad, resto } = separarCantidad(busqueda);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const sugerencias = useMemo(() => buscarProductos(productos, resto), [productos, resto]);

  const enfocar = useCallback(() => setTimeout(() => buscador.current?.focus(), 0), []);

  const agregar = (p: Producto, cant: number) => {
    setItems((its) => agregarItem(its, {
      productoId: p.id, codigo: p.codigo, nombre: p.nombre, cantidad: cant,
      precioUnit: p.precio, costoUnit: costoKit(p, porId), descuento: null,
    }));
    const yaEnLista = items.find((it) => it.productoId === p.id)?.cantidad ?? 0;
    if (stockKit(p, porId) - yaEnLista - cant < 0) setAviso({ tipo: "error", texto: `Ojo: según el sistema no queda stock de ${p.nombre}.` });
    else setAviso(null);
    setBusqueda("");
    setMarcado(0);
    enfocar();
  };

  const alEnter = () => {
    const exacto = buscarPorCodigo(resto);
    if (exacto) return agregar(exacto, cantidad);
    const elegido = sugerencias[marcado];
    if (elegido) return agregar(elegido, cantidad);
    if (resto.trim()) setAviso({ tipo: "error", texto: `No encontré "${resto.trim()}".` });
  };

  const cerrarModal = () => { setModal(null); enfocar(); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (modal) return;
      // Si el lector escanea con el foco en otro lado, el texto va igual al buscador.
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA" && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        buscador.current?.focus();
      }
      if (e.key === "F12" && items.length) { e.preventDefault(); setModal("cobrar"); }
      if (e.key === "F9" && items.length) { e.preventDefault(); setModal("general"); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [modal, items.length]);

  const cobrar = (pagos: Parameters<typeof registrarVenta>[2], vuelto: number) => {
    const v = registrarVenta(items, general, pagos, vuelto);
    const medios = v.pagos.map((p) => MEDIOS_PAGO.find((m) => m.id === p.medio)?.nombre).join(" + ");
    setAviso({ tipo: "ok", texto: `Venta #${v.numero} registrada: ${pesos(v.total)} (${medios})${vuelto > 0 ? `. Vuelto: ${pesos(vuelto)}` : ""}` });
    setItems([]);
    setGeneral(null);
    cerrarModal();
  };

  const cancelarVenta = () => {
    if (items.length && !confirmarCancelar()) return;
    setItems([]); setGeneral(null); setAviso(null); enfocar();
  };

  return (
    <div className="venta">
      <section className="venta-izq">
        <div className="buscador">
          <input
            ref={buscador}
            autoFocus
            value={busqueda}
            placeholder="Escaneá el código o escribí el nombre (ej: santa malbec)"
            onChange={(e) => { setBusqueda(e.target.value); setMarcado(0); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); alEnter(); }
              if (e.key === "ArrowDown") { e.preventDefault(); setMarcado((m) => Math.min(m + 1, sugerencias.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(m - 1, 0)); }
              if (e.key === "Escape") setBusqueda("");
            }}
          />
          {sugerencias.length > 0 && (
            <ul className="sugerencias">
              {sugerencias.map((p, i) => (
                <li key={p.id} className={i === marcado ? "marcado" : ""} onMouseDown={(e) => { e.preventDefault(); agregar(p, cantidad); }}>
                  <span>
                    <b>{p.nombre}</b>
                    <small>{p.codigo} · {p.departamento} · stock {stockKit(p, porId)}</small>
                  </span>
                  <span className="precio">{cantidad > 1 && `${cantidad} × `}{pesos(p.precio)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {aviso && <div className={`aviso ${aviso.tipo}`} onClick={() => setAviso(null)}>{aviso.texto}</div>}

        {items.length === 0 ? (
          <div className="vacio">
            <p>Lista vacía. Escaneá un producto para empezar.</p>
            {productos.length === 0 && (
              <p className="tenue">
                Todavía no hay productos cargados. <Link href="/productos/importar">Importá el Excel de Eleventa</Link>,{" "}
                <Link href="/productos">cargá uno a mano</Link> o{" "}
                <button className="enlace" onClick={() => { cargarEjemplos(); enfocar(); }}>probá con productos de ejemplo</button>.
              </p>
            )}
          </div>
        ) : (
          <table className="carrito">
            <thead>
              <tr><th>Producto</th><th className="num">Cant.</th><th className="num">Precio</th><th className="num">Desc.</th><th className="num">Importe</th></tr>
            </thead>
            <tbody>
              {items.map((it, i) => {
                const desc = brutoItem(it) - subtotalItem(it);
                return (
                  <tr key={it.productoId} onClick={() => setModal({ item: i })} title="Tocá para cambiar cantidad o hacer descuento">
                    <td>{it.nombre}<small>{it.codigo}</small></td>
                    <td className="num">{it.cantidad}</td>
                    <td className="num">{pesos(it.precioUnit)}</td>
                    <td className="num desc">{desc > 0 ? `−${pesos(desc)}` : ""}</td>
                    <td className="num"><b>{pesos(subtotalItem(it))}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <aside className="venta-der">
        <button className="total" disabled={!items.length} onClick={() => setModal("general")} title="Tocá para hacer un descuento general (F9)">
          <span>Total</span>
          <strong>{pesos(t.total)}</strong>
          {t.descuentoTotal > 0 && <small>Descuento: −{pesos(t.descuentoTotal)}</small>}
        </button>
        <div className="detalle">
          <div><span>Productos</span><span>{t.unidades}</span></div>
          <div><span>Subtotal</span><span>{pesos(t.bruto)}</span></div>
          {t.descuentoItems > 0 && <div><span>Desc. por producto</span><span>−{pesos(t.descuentoItems)}</span></div>}
          {t.descuentoGeneral > 0 && <div><span>Desc. general</span><span>−{pesos(t.descuentoGeneral)}</span></div>}
        </div>
        <button className="primario cobrar" disabled={!items.length} onClick={() => setModal("cobrar")}>Cobrar (F12)</button>
        <button className="secundario" disabled={!items.length} onClick={cancelarVenta}>Cancelar venta</button>
        <p className="ayuda">
          <b>Atajos:</b> Enter agrega · ↑↓ elige · <b>3*</b> antes del código vende 3 · F9 descuento general · F12 cobrar
        </p>
      </aside>

      {modal === "cobrar" && <CobrarModal total={t.total} onConfirmar={cobrar} onCerrar={cerrarModal} />}
      {modal === "general" && (
        <DescuentoModal titulo="Descuento general" base={t.subtotal} actual={general} onAplicar={setGeneral} onCerrar={cerrarModal} />
      )}
      {modal && typeof modal === "object" && items[modal.item] && (
        <ItemModal
          item={items[modal.item]}
          onGuardar={(nuevo) => setItems(items.map((x, j) => (j === modal.item ? nuevo : x)))}
          onQuitar={() => setItems(items.filter((_, j) => j !== modal.item))}
          onCerrar={cerrarModal}
        />
      )}
    </div>
  );
}

function confirmarCancelar() {
  return window.confirm("¿Cancelar esta venta? Se borra la lista de productos.");
}
