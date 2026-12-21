"use client";
// Administración de clientes, como en Eleventa: lista a la izquierda, ficha a la derecha.
import { useMemo, useState } from "react";
import { eliminarCliente, guardarCliente, saldo, useDatos, type DatosCliente } from "@/lib/datos";
import { leerNumero, pesos } from "@/lib/dinero";
import { normalizar } from "@/lib/importar";
import type { Cliente } from "@/lib/tipos";

const VACIO: DatosCliente = { nombre: "", telefono: "", email: "", domicilio: "", notas: "", credito: false, limite: 0, saldoInicial: 0 };

export default function Clientes() {
  const datos = useDatos();
  const [q, setQ] = useState("");
  const [elegido, setElegido] = useState<string | null>(null);
  const [form, setForm] = useState<DatosCliente>(VACIO);
  const [limite, setLimite] = useState("");
  const [inicial, setInicial] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const lista = useMemo(() => datos.clientes.filter((c) => c.activo && (!q.trim() || normalizar(`${c.folio} ${c.nombre} ${c.telefono}`).includes(normalizar(q)))).sort((a, b) => a.nombre.localeCompare(b.nombre)), [datos.clientes, q]);
  const actual = datos.clientes.find((c) => c.id === elegido);
  const compras = useMemo(() => actual ? datos.ventas.filter((v) => !v.anulada && v.clienteId === actual.id) : [], [datos.ventas, actual]);

  const abrir = (c?: Cliente) => {
    setElegido(c?.id ?? null);
    setForm(c ? { nombre: c.nombre, telefono: c.telefono, email: c.email, domicilio: c.domicilio, notas: c.notas, credito: c.credito, limite: c.limite, saldoInicial: c.saldoInicial ?? 0 } : VACIO);
    setLimite(c?.limite ? String(c.limite) : "");
    setInicial(c?.saldoInicial ? String(c.saldoInicial) : "");
    setMsg(null);
  };
  const campo = (k: keyof DatosCliente) => ({ value: String(form[k] ?? ""), onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }) });
  const guardar = () => {
    const r = guardarCliente({ ...form, limite: leerNumero(limite), saldoInicial: leerNumero(inicial) }, elegido ?? undefined);
    if (!r.ok) return setMsg({ ok: false, texto: r.error });
    setElegido(r.cliente.id);
    setMsg({ ok: true, texto: "Cliente guardado." });
  };
  const exportar = () => {
    const filas = [["Folio", "Nombre", "Teléfono", "Correo", "Domicilio", "Crédito", "Límite", "Saldo"], ...lista.map((c) => [c.folio, c.nombre, c.telefono, c.email, c.domicilio, c.credito ? "Sí" : "No", c.limite, saldo(datos, c.id)])];
    const csv = filas.map((f) => f.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
    a.download = "clientes.csv";
    a.click();
  };

  return (
    <div className="pagina ancha">
      <div className="encabezado"><h1>Administración de clientes <small>Todos los clientes del negocio (crédito, facturación, etc.)</small></h1></div>
      <div className="maestro-detalle">
        <aside className="maestro">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente" />
          <ul className="lista-clientes">
            {lista.map((c) => (
              <li key={c.id} className={c.id === elegido ? "marcado" : ""} onClick={() => abrir(c)}>
                <span className="avatar">{c.nombre[0]?.toUpperCase()}</span>
                <span className="folio">{c.folio}</span>
                <span className="nombre">{c.nombre}{c.credito && <small> crédito</small>}</span>
                <span className="num">{saldo(datos, c.id) ? pesos(saldo(datos, c.id)) : ""}</span>
              </li>
            ))}
            {lista.length === 0 && <li className="tenue">Sin clientes.</li>}
          </ul>
          <button onClick={exportar} disabled={!lista.length}>Exportar a Excel (CSV)</button>
        </aside>
        <section className="panel">
          <div className="botones">
            <button onClick={() => abrir()}>+ Nuevo cliente</button>
            <button className="peligro" disabled={!actual} onClick={() => {
              if (!actual || !window.confirm(`¿Eliminar a ${actual.nombre}?`)) return;
              const err = eliminarCliente(actual.id);
              if (err) setMsg({ ok: false, texto: err }); else abrir();
            }}>Eliminar</button>
          </div>
          <h2>{actual ? `${actual.nombre} (folio ${actual.folio})` : "Nuevo cliente"}</h2>
          <form className="formulario" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
            <label className="ancho">Nombre y apellido<input {...campo("nombre")} /></label>
            <label>Teléfono<input {...campo("telefono")} inputMode="tel" /></label>
            <label>Correo electrónico<input {...campo("email")} type="email" /></label>
            <label className="ancho">Domicilio<input {...campo("domicilio")} /></label>
            <label className="ancho">Notas / comentarios<input {...campo("notas")} /></label>
            <label className="check ancho"><input type="checkbox" checked={form.credito} onChange={(e) => setForm({ ...form, credito: e.target.checked })} /> Tiene crédito autorizado</label>
            {form.credito && <label>Límite de crédito (vacío = sin límite)<input inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} /></label>}
            {form.credito && <label>Saldo que trae de Eleventa<input inputMode="decimal" value={inicial} onChange={(e) => setInicial(e.target.value)} placeholder="0" /></label>}
            {msg && <p className={`ancho ${msg.ok ? "vuelto" : "alerta"}`}>{msg.texto}</p>}
            <div className="acciones ancho"><button className="primario">Guardar</button></div>
          </form>
          {actual && (
            <div className="tarjetas">
              <div className="tarjeta chica"><span>Saldo</span><b>{pesos(saldo(datos, actual.id))}</b></div>
              <div className="tarjeta chica"><span>Compras</span><b>{compras.length}</b></div>
              <div className="tarjeta chica"><span>Total comprado</span><b>{pesos(compras.reduce((s, v) => s + v.total, 0))}</b></div>
              <div className="tarjeta chica"><span>Última compra</span><b>{compras.at(-1) ? new Date(compras.at(-1)!.fecha).toLocaleDateString("es-AR") : "—"}</b></div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
