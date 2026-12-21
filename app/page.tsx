"use client";
// Pantalla de venta. Copia el funcionamiento de Eleventa: varios tickets a la vez,
// artículo común, buscador, entradas/salidas de caja, verificador y cobro con F12.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  useDatos, buscarPorCodigo, registrarVenta, cargarEjemplos, ticketsAbiertos, actualizarTicket,
  nuevoTicket, elegirTicket, cerrarTicket, cambiarTicket, asignarCliente, saldo,
} from "@/lib/datos";
import { buscarProductos, separarCantidad } from "@/lib/buscar";
import { calcularTotales, agregarItem, subtotalItem, brutoItem } from "@/lib/venta";
import { pesos } from "@/lib/dinero";
import { costoKit, stockKit } from "@/lib/kits";
import { CobrarModal, type ClienteCobro } from "@/components/CobrarModal";
import { DescuentoModal } from "@/components/DescuentoModal";
import { ItemModal } from "@/components/ItemModal";
import { ArticuloComunModal, AsignarClienteModal, BuscarModal, CajaModal, VerificadorModal } from "@/components/VentaModales";
import { MEDIOS_PAGO, type Descuento, type ItemVenta, type Producto } from "@/lib/tipos";

type Aviso = { tipo: "ok" | "error"; texto: string } | null;
type Ventana = null | "cobrar" | "general" | "comun" | "buscar" | "entrada" | "salida" | "verificador" | "cliente" | { item: number };

export default function PantallaVenta() {
  const datos = useDatos();
  const { productos } = datos;
  const { tickets, activo } = ticketsAbiertos(datos);
  const ticket = tickets[activo];
  const items = ticket.items;
  const general = ticket.descuentoGeneral;
  const setItems = (its: ItemVenta[]) => actualizarTicket({ items: its });
  const setGeneral = (d: Descuento | null) => actualizarTicket({ descuentoGeneral: d });

  const [busqueda, setBusqueda] = useState("");
  const [marcado, setMarcado] = useState(0);
  const [fila, setFila] = useState(-1); // renglón elegido del ticket (↑↓, +/-, Supr)
  const [modal, setModal] = useState<Ventana>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const buscador = useRef<HTMLInputElement>(null);

  const t = calcularTotales(items, general);
  const { cantidad, resto } = separarCantidad(busqueda);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const sugerencias = useMemo(() => buscarProductos(productos, resto), [productos, resto]);
  const filaActual = fila >= 0 && fila < items.length ? fila : items.length - 1;

  // No le saca el foco a una ventana abierta.
  const enfocar = useCallback(() => setTimeout(() => { if (!document.querySelector(".fondo-modal")) buscador.current?.focus(); }, 0), []);

  const agregar = (p: Producto, cant: number) => {
    const nuevos = agregarItem(items, {
      productoId: p.id, codigo: p.codigo, nombre: p.nombre, cantidad: cant,
      precioUnit: p.precio, costoUnit: costoKit(p, porId), descuento: null,
    });
    setItems(nuevos);
    setFila(nuevos.findIndex((x) => x.productoId === p.id));
    const yaEnLista = items.find((it) => it.productoId === p.id)?.cantidad ?? 0;
    if (stockKit(p, porId) - yaEnLista - cant < 0) setAviso({ tipo: "error", texto: `Ojo: según el sistema no queda stock de ${p.nombre}.` });
    else setAviso(null);
    setBusqueda("");
    setMarcado(0);
    enfocar();
  };

  const agregarComun = (nombre: string, precio: number, cant: number) => {
    const comun: ItemVenta = { productoId: `comun-${Date.now()}`, codigo: "", nombre, cantidad: cant, precioUnit: precio, costoUnit: 0, descuento: null };
    setItems([...items, comun]);
    setFila(items.length);
  };

  const alEnter = () => {
    const exacto = buscarPorCodigo(resto);
    if (exacto) return agregar(exacto, cantidad);
    const elegido = sugerencias[marcado];
    if (elegido) return agregar(elegido, cantidad);
    if (resto.trim()) setAviso({ tipo: "error", texto: `No encontré "${resto.trim()}". Probá con F10 para buscar.` });
  };

  const cambiarCantidad = (i: number, delta: number) => {
    const it = items[i];
    if (!it) return;
    const c = it.cantidad + delta;
    if (c <= 0) return borrar(i);
    setItems(items.map((x, j) => (j === i ? { ...x, cantidad: c } : x)));
  };
  const borrar = (i: number) => {
    if (!items[i]) return;
    setItems(items.filter((_, j) => j !== i));
    setFila(Math.max(0, i - 1));
  };

  const cerrarModal = () => { setModal(null); enfocar(); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (modal) return;
      const tag = (e.target as HTMLElement)?.tagName;
      const enOtroCampo = tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && e.target !== buscador.current);
      // Si el lector escanea con el foco en otro lado, el texto va igual al buscador.
      if (!enOtroCampo && tag !== "INPUT" && e.key.length === 1 && !e.ctrlKey && !e.metaKey) buscador.current?.focus();
      const buscadorVacio = !buscador.current?.value;
      if (e.ctrlKey && (e.key === "p" || e.key === "P")) { e.preventDefault(); setModal("comun"); return; }
      const teclas: Record<string, () => void> = {
        F12: () => items.length && setModal("cobrar"),
        F5: () => { cambiarTicket(); setFila(-1); enfocar(); },
        F6: () => { nuevoTicket(); setFila(-1); setAviso(null); enfocar(); },
        F7: () => setModal("entrada"),
        F8: () => setModal("salida"),
        F9: () => setModal("verificador"),
        F10: () => setModal("buscar"),
        Insert: () => setModal("comun"),
      };
      if (teclas[e.key]) { e.preventDefault(); teclas[e.key](); return; }
      if (enOtroCampo || !buscadorVacio || !items.length) return;
      // Con el buscador vacío las flechas y +/- manejan el ticket, como en Eleventa.
      if (e.key === "ArrowUp") { e.preventDefault(); setFila(Math.max(filaActual - 1, 0)); }
      if (e.key === "ArrowDown") { e.preventDefault(); setFila(Math.min(filaActual + 1, items.length - 1)); }
      if (e.key === "+") { e.preventDefault(); cambiarCantidad(filaActual, +1); }
      if (e.key === "-") { e.preventDefault(); cambiarCantidad(filaActual, -1); }
      if (e.key === "Delete") { e.preventDefault(); borrar(filaActual); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const cobrar = (pagos: Parameters<typeof registrarVenta>[2], vuelto: number) => {
    const v = registrarVenta(items, general, pagos, vuelto, ticket.clienteId);
    const medios = v.pagos.map((p) => MEDIOS_PAGO.find((m) => m.id === p.medio)?.nombre).join(" + ");
    setAviso({ tipo: "ok", texto: `Venta #${v.numero} registrada: ${pesos(v.total)} (${medios})${vuelto > 0 ? `. Vuelto: ${pesos(vuelto)}` : ""}` });
    cerrarTicket();
    setFila(-1);
    cerrarModal();
  };

  const cancelarVenta = () => {
    if (items.length && !window.confirm("¿Cancelar este ticket? Se borra la lista de productos.")) return;
    cerrarTicket(); setFila(-1); setAviso(null); enfocar();
  };

  const totalTicket = (i: number) => calcularTotales(tickets[i].items, tickets[i].descuentoGeneral).total;
  const cliente = datos.clientes.find((c) => c.id === ticket.clienteId);
  const clienteCobro: ClienteCobro = cliente
    ? { nombre: cliente.nombre, credito: cliente.credito, disponible: cliente.limite > 0 ? cliente.limite - saldo(datos, cliente.id) : null }
    : null;
  const ultima = datos.ventas.at(-1);

  return (
    <div className="venta">
      <div className="titulo-modulo">VENTA - Ticket {activo + 1}{cliente && <span> · Cliente: {cliente.nombre}</span>}</div>

      <div className="fila-codigo">
        <label htmlFor="codigo">Código del producto:</label>
        <div className="buscador">
          <input
            id="codigo"
            ref={buscador}
            autoFocus
            value={busqueda}
            placeholder="Escaneá o escribí el nombre (ej: santa malbec)"
            onChange={(e) => { setBusqueda(e.target.value); setMarcado(0); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); alEnter(); }
              if (sugerencias.length && e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); setMarcado((m) => Math.min(m + 1, sugerencias.length - 1)); }
              if (sugerencias.length && e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); setMarcado((m) => Math.max(m - 1, 0)); }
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
        <button className="agregar" onClick={alEnter}><kbd>ENTER</kbd> Agregar producto</button>
      </div>

      <div className="barra-acciones">
        <button onClick={() => setModal("comun")}><kbd>INS</kbd> Varios</button>
        <button onClick={() => setModal("comun")}><kbd>CTRL+P</kbd> Art. común</button>
        <button onClick={() => setModal("buscar")}><kbd>F10</kbd> Buscar</button>
        <button onClick={() => setModal("entrada")}><kbd>F7</kbd> Entradas</button>
        <button onClick={() => setModal("salida")}><kbd>F8</kbd> Salidas</button>
        <button disabled={!items.length} onClick={() => borrar(filaActual)}><kbd>DEL</kbd> Borrar art.</button>
        <button onClick={() => setModal("verificador")}><kbd>F9</kbd> Verificador</button>
      </div>

      <div className="tickets">
        {tickets.map((tk, i) => (
          <button key={tk.id} className={`ticket-tab ${i === activo ? "activo" : ""}`} onClick={() => { elegirTicket(i); setFila(-1); enfocar(); }}>
            Ticket {i + 1}{tk.items.length > 0 && i !== activo && <small>{pesos(totalTicket(i))}</small>}
          </button>
        ))}
      </div>

      {aviso && <div className={`aviso ${aviso.tipo}`} onClick={() => setAviso(null)}>{aviso.texto}</div>}

      <div className="carrito-caja">
        <table className="carrito">
          <thead>
            <tr><th>Código de barras</th><th>Descripción del producto</th><th className="num">Precio venta</th><th className="num">Cant.</th><th className="num importe">Importe</th><th className="num">Existencia</th><th className="num">Descuento</th></tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const desc = brutoItem(it) - subtotalItem(it);
              const p = porId.get(it.productoId);
              return (
                <tr key={it.productoId} className={i === filaActual ? "elegida" : ""} onClick={() => { setFila(i); setModal({ item: i }); }} title="Tocá para cambiar cantidad o hacer descuento">
                  <td className="mono">{it.codigo || "—"}</td>
                  <td>{it.nombre}</td>
                  <td className="num">{pesos(it.precioUnit)}</td>
                  <td className="num">{it.cantidad}</td>
                  <td className="num importe"><b>{pesos(subtotalItem(it))}</b></td>
                  <td className="num tenue">{p ? stockKit(p, porId) : ""}</td>
                  <td className="num desc">{desc > 0 ? `−${pesos(desc)}` : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {items.length === 0 && (
          <div className="vacio">
            <p>Escaneá un producto para empezar.</p>
            {productos.length === 0 && (
              <p className="tenue">
                Todavía no hay productos cargados. <Link href="/productos/importar">Importá el Excel de Eleventa</Link>,{" "}
                <Link href="/productos">cargá uno a mano</Link> o{" "}
                <button className="enlace" onClick={() => { cargarEjemplos(); enfocar(); }}>probá con productos de ejemplo</button>.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="pie-venta">
        <div className="pie-izq">
          <p className="cuenta"><b>{t.unidades}</b> Productos en la venta actual.
            {t.descuentoTotal > 0 && <span className="desc"> Descuento: −{pesos(t.descuentoTotal)}</span>}</p>
          <div className="botones-pie">
            <button onClick={() => { cambiarTicket(); setFila(-1); enfocar(); }} disabled={tickets.length < 2}><kbd>F5</kbd> Cambiar</button>
            <button onClick={() => { nuevoTicket(); setFila(-1); setAviso(null); enfocar(); }}><kbd>F6</kbd> Pendiente</button>
            <button disabled={!items.length} onClick={cancelarVenta}>Eliminar</button>
            <button onClick={() => setModal("cliente")}>{cliente ? `Cliente: ${cliente.nombre}` : "Asignar cliente"}</button>
          </div>
        </div>
        <button className="primario cobrar" disabled={!items.length} onClick={() => setModal("cobrar")}><kbd>F12</kbd> Cobrar</button>
        <button className="total" disabled={!items.length} onClick={() => setModal("general")} title="Tocá para hacer un descuento general">
          <strong>{pesos(t.total)}</strong>
          <small>Subtotal: {pesos(t.bruto)}</small>
        </button>
      </div>

      <div className="ultimo">
        {ultima ? (
          <span>
            Último ticket #{ultima.numero}: <b>Total {pesos(ultima.total)}</b> · Pagó con {ultima.pagos.map((p) => MEDIOS_PAGO.find((m) => m.id === p.medio)?.nombre).join(" + ")}
            {" "}· Cambio {pesos(ultima.vuelto)}
          </span>
        ) : <span className="tenue">Todavía no hay ventas.</span>}
        <span className="ultimo-botones">
          {ultima && <Link className="boton" href={`/ticket?n=${ultima.numero}`} target="_blank">Reimprimir último ticket</Link>}
          <Link className="boton" href="/ventas">Ventas del día y devoluciones</Link>
        </span>
      </div>

      {modal === "cobrar" && <CobrarModal total={t.total} cliente={clienteCobro} onConfirmar={cobrar} onCerrar={cerrarModal} />}
      {modal === "cliente" && (
        <AsignarClienteModal clientes={datos.clientes} saldoDe={(cid) => saldo(datos, cid)} actual={ticket.clienteId} onElegir={asignarCliente} onCerrar={cerrarModal} />
      )}
      {modal === "general" && (
        <DescuentoModal titulo="Descuento general" base={t.subtotal} actual={general} onAplicar={setGeneral} onCerrar={cerrarModal} />
      )}
      {modal === "comun" && <ArticuloComunModal onAgregar={agregarComun} onCerrar={cerrarModal} />}
      {modal === "buscar" && <BuscarModal productos={productos} porId={porId} onElegir={(p) => agregar(p, 1)} onCerrar={cerrarModal} />}
      {(modal === "entrada" || modal === "salida") && <CajaModal tipo={modal} onHecho={(texto) => setAviso({ tipo: "ok", texto })} onCerrar={cerrarModal} />}
      {modal === "verificador" && <VerificadorModal productos={productos} porId={porId} onCerrar={cerrarModal} />}
      {modal && typeof modal === "object" && items[modal.item] && (
        <ItemModal
          item={items[modal.item]}
          onGuardar={(nuevo) => setItems(items.map((x, j) => (j === modal.item ? nuevo : x)))}
          onQuitar={() => borrar(modal.item)}
          onCerrar={cerrarModal}
        />
      )}
    </div>
  );
}
