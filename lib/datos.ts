"use client";
// Guardado de datos. En esta primera versión todo queda en el navegador
// (modo prueba). Más adelante se reemplaza por la base de datos en la nube
// (Supabase) sin cambiar las pantallas.
import { useSyncExternalStore } from "react";
import { siguienteCodigoInterno } from "./codigos";
import { calcularTotales } from "./venta";
import type { FilaImportada } from "./importar";
import { movimientosStock, resolverProducto, type KitLeido } from "./kits";
import { redondear } from "./dinero";
import { resumenTurno, saldoCliente } from "./caja";
import { armarDevolucion, devuelto } from "./devoluciones";
import type { Abono, Cliente, Corte, Descuento, Proveedor, ItemVenta, MovimientoCaja, MovimientoInv, Pago, Producto, Ticket, TipoMovInv, Venta } from "./tipos";

type Estado = {
  productos: Producto[];
  ventas: Venta[];
  tickets: Ticket[]; // tickets abiertos en la pantalla de venta (F6 pendiente)
  ticketActivo: number;
  caja: MovimientoCaja[]; // entradas y salidas de efectivo
  cortes: Corte[];
  fondoTurno: number | null; // fondo inicial del turno, si se cargó a mano
  movInv: MovimientoInv[]; // kardex
  clientes: Cliente[];
  abonos: Abono[];
  proveedores: Proveedor[];
  listaCompras: { productoId: string; cantidad: number }[];
};

const CLAVE = "vinoteca-pos-v1";
const VACIO: Estado = { productos: [], ventas: [], tickets: [], ticketActivo: 0, caja: [], cortes: [], fondoTurno: null, movInv: [], clientes: [], abonos: [], proveedores: [], listaCompras: [] };
let estado: Estado = VACIO;
let cargado = false;
const oyentes = new Set<() => void>();

function cargar() {
  if (cargado || typeof window === "undefined") return;
  cargado = true;
  try {
    const raw = window.localStorage.getItem(CLAVE);
    if (raw) estado = { ...VACIO, ...JSON.parse(raw) };
  } catch {
    estado = VACIO;
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== CLAVE || !e.newValue) return;
    estado = { ...VACIO, ...JSON.parse(e.newValue) };
    oyentes.forEach((o) => o());
  });
}

function guardar(nuevo: Estado) {
  estado = nuevo;
  window.localStorage.setItem(CLAVE, JSON.stringify(estado));
  oyentes.forEach((o) => o());
}

function suscribir(o: () => void) {
  cargar();
  oyentes.add(o);
  return () => oyentes.delete(o);
}

export function useDatos(): Estado {
  return useSyncExternalStore(
    suscribir,
    () => (cargar(), estado),
    () => VACIO,
  );
}

const id = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
const ahora = () => new Date().toISOString();

export function nuevoCodigoInterno(): string {
  cargar();
  return siguienteCodigoInterno(estado.productos.map((p) => p.codigo));
}

export function buscarPorCodigo(codigo: string): Producto | undefined {
  cargar();
  const c = codigo.trim();
  return estado.productos.find((p) => p.activo && p.codigo === c);
}

export type DatosProducto = Omit<Producto, "id" | "actualizado">;

export function guardarProducto(datos: DatosProducto, idExistente?: string): { ok: true; producto: Producto } | { ok: false; error: string } {
  cargar();
  const codigo = datos.codigo.trim();
  if (!datos.nombre.trim()) return { ok: false, error: "Falta el nombre del producto." };
  if (!codigo) return { ok: false, error: "Falta el código de barras." };
  const repetido = estado.productos.find((p) => p.codigo === codigo && p.id !== idExistente);
  if (repetido) return { ok: false, error: `El código ${codigo} ya lo usa "${repetido.nombre}".` };
  const producto: Producto = { ...datos, codigo, nombre: datos.nombre.trim(), id: idExistente ?? id(), actualizado: ahora() };
  const productos = idExistente
    ? estado.productos.map((p) => (p.id === idExistente ? producto : p))
    : [...estado.productos, producto];
  guardar({ ...estado, productos });
  return { ok: true, producto };
}

// Importa productos. Si el código ya existe, actualiza ese producto.
export function importarProductos(filas: FilaImportada[]): { nuevos: number; actualizados: number } {
  cargar();
  const productos = [...estado.productos];
  const porCodigo = new Map(productos.map((p, i) => [p.codigo, i]));
  let nuevos = 0;
  let actualizados = 0;
  for (const f of filas) {
    let codigo = f.codigo;
    if (!codigo) codigo = siguienteCodigoInterno(productos.map((p) => p.codigo));
    const base = {
      codigo,
      nombre: f.nombre,
      marca: f.marca,
      variedad: f.variedad,
      tamano: f.tamano,
      departamento: f.departamento,
      costo: f.costo,
      precio: f.precio,
      stock: f.stock,
      stockMinimo: f.stockMinimo,
      activo: true,
      actualizado: ahora(),
    };
    const i = porCodigo.get(codigo);
    if (i !== undefined) {
      productos[i] = { ...productos[i], ...base };
      actualizados++;
    } else {
      porCodigo.set(codigo, productos.length);
      productos.push({ ...base, id: id() });
      nuevos++;
    }
  }
  guardar({ ...estado, productos });
  return { nuevos, actualizados };
}

export function registrarVenta(items: ItemVenta[], descuentoGeneral: Descuento | null, pagos: Pago[], vuelto: number, clienteId?: string): Venta {
  cargar();
  const t = calcularTotales(items, descuentoGeneral);
  const venta: Venta = {
    id: id(),
    numero: (estado.ventas.at(-1)?.numero ?? 0) + 1,
    fecha: ahora(),
    items,
    descuentoGeneral,
    subtotal: t.subtotal,
    total: t.total,
    pagos: pagos.filter((p) => p.monto > 0),
    vuelto,
    anulada: false,
    ...(clienteId ? { clienteId } : {}),
  };
  const { productos, movs } = moverStock(items, -1, "venta", venta.numero);
  guardar({ ...estado, productos, ventas: [...estado.ventas, venta], movInv: [...estado.movInv, ...movs] });
  return venta;
}

export function anularVenta(ventaId: string) {
  cargar();
  const venta = estado.ventas.find((v) => v.id === ventaId);
  if (!venta || venta.anulada) return;
  // Solo vuelve al stock lo que no se había devuelto antes.
  const quedan = venta.items.map((it) => ({ ...it, cantidad: it.cantidad - devuelto(venta, it.productoId) })).filter((it) => it.cantidad > 0);
  const { productos, movs } = moverStock(quedan, +1, "anulacion", venta.numero);
  guardar({
    ...estado,
    productos,
    ventas: estado.ventas.map((v) => (v.id === ventaId ? { ...v, anulada: true } : v)),
    movInv: [...estado.movInv, ...movs],
  });
}

// Suma (+1) o resta (-1) stock por los ítems; los kits mueven sus componentes.
function moverStock(items: ItemVenta[], signo: 1 | -1, tipo: TipoMovInv, ventaNumero: number) {
  const porId = new Map(estado.productos.map((p) => [p.id, p]));
  const mov = new Map<string, number>();
  for (const it of items) {
    for (const [pid, cant] of movimientosStock(porId.get(it.productoId), it.productoId, it.cantidad)) {
      mov.set(pid, (mov.get(pid) ?? 0) + cant);
    }
  }
  const fecha = ahora();
  const movs: MovimientoInv[] = [];
  const productos = estado.productos.map((p) => {
    if (!mov.has(p.id)) return p;
    const cantidad = signo * mov.get(p.id)!;
    movs.push({ id: id(), fecha, productoId: p.id, tipo, cantidad, stockAntes: p.stock, stockDespues: p.stock + cantidad, ventaNumero });
    return { ...p, stock: p.stock + cantidad };
  });
  return { productos, movs };
}

// Crea o actualiza kits. Devuelve avisos de componentes que no se encontraron.
export function importarKits(kits: KitLeido[]): { cargados: number; avisos: string[] } {
  cargar();
  const avisos: string[] = [];
  let productos = [...estado.productos];
  let cargados = 0;
  for (const k of kits) {
    const comps = k.componentes.map((c) => ({ c, p: resolverProducto(c.ref, productos.filter((x) => !x.componentes?.length)) }));
    const faltan = comps.filter((x) => !x.p);
    if (faltan.length) {
      avisos.push(`Kit "${k.nombre}": no encontré ${faltan.map((x) => `"${x.c.ref}"`).join(", ")}. Usá el código de barras o el nombre exacto.`);
      continue;
    }
    const existente = productos.find((p) => (k.codigo && p.codigo === k.codigo) || p.nombre === k.nombre);
    const codigo = k.codigo || existente?.codigo || siguienteCodigoInterno(productos.map((p) => p.codigo));
    const kit: Producto = {
      id: existente?.id ?? id(), codigo, nombre: k.nombre, marca: "", variedad: "", tamano: "", departamento: "Kits y promos",
      costo: 0, precio: k.precio, stock: 0, stockMinimo: 0, activo: true, actualizado: ahora(),
      componentes: comps.map((x) => ({ productoId: x.p!.id, cantidad: x.c.cantidad })),
    };
    productos = existente ? productos.map((p) => (p.id === existente.id ? kit : p)) : [...productos, kit];
    cargados++;
  }
  guardar({ ...estado, productos });
  return { cargados, avisos };
}

export function cargarEjemplos() {
  cargar();
  if (estado.productos.length) return;
  const ej: [string, string, string, string, number, number, number][] = [
    ["Santa Julia", "Malbec", "Vinos tintos", "7790240000016", 3200, 5200, 24],
    ["Santa Julia", "Cabernet Sauvignon", "Vinos tintos", "7790240000023", 3200, 5200, 12],
    ["Santa Julia", "Chardonnay", "Vinos blancos", "7790240000030", 3100, 5000, 10],
    ["Santa Julia", "Rosé", "Vinos rosados", "7790240000047", 3100, 5000, 6],
    ["Alamos", "Malbec", "Vinos tintos", "7794450000011", 6500, 10500, 18],
    ["Rutini", "Cabernet Malbec", "Vinos tintos", "7790480000019", 19000, 29900, 5],
    ["Chandon", "Extra Brut", "Espumantes", "7790950000012", 11000, 17500, 9],
    ["Fernet Branca", "", "Aperitivos", "7790290000017", 9800, 14500, 15],
    ["Coca Cola", "", "Bebidas sin alcohol", "7790895000997", 2100, 3500, 20],
  ];
  const productos: Producto[] = ej.map(([marca, variedad, departamento, codigo, costo, precio, stock]) => ({
    id: id(),
    codigo,
    nombre: `${marca} ${variedad} ${marca === "Coca Cola" ? "2.25L" : "750ml"}`.replace("  ", " "),
    marca,
    variedad,
    tamano: marca === "Coca Cola" ? "2.25L" : "750ml",
    departamento,
    costo,
    precio,
    stock,
    stockMinimo: 3,
    activo: true,
    actualizado: ahora(),
  }));
  const fernet = productos.find((p) => p.marca === "Fernet Branca")!;
  const coca = productos.find((p) => p.marca === "Coca Cola")!;
  productos.push({ ...fernet, id: id(), codigo: siguienteCodigoInterno(productos.map((p) => p.codigo)), nombre: "Promo Fernet + Coca",
    marca: "", variedad: "", tamano: "", departamento: "Kits y promos", costo: 0, precio: 16900, stock: 0, stockMinimo: 0,
    componentes: [{ productoId: fernet.id, cantidad: 1 }, { productoId: coca.id, cantidad: 1 }] });
  guardar({ ...estado, productos });
}

// ---------- Tickets abiertos (venta en curso) ----------

const ticketVacio = (): Ticket => ({ id: id(), items: [], descuentoGeneral: null });

export function ticketsAbiertos(e: Estado): { tickets: Ticket[]; activo: number } {
  const tickets = e.tickets.length ? e.tickets : [ticketVacio()];
  return { tickets, activo: Math.min(e.ticketActivo, tickets.length - 1) };
}

export function actualizarTicket(cambio: Partial<Omit<Ticket, "id">>) {
  cargar();
  const { tickets, activo } = ticketsAbiertos(estado);
  guardar({ ...estado, tickets: tickets.map((t, i) => (i === activo ? { ...t, ...cambio } : t)), ticketActivo: activo });
}

// F6: deja el ticket actual pendiente y abre uno nuevo.
export function nuevoTicket() {
  cargar();
  const { tickets } = ticketsAbiertos(estado);
  guardar({ ...estado, tickets: [...tickets, ticketVacio()], ticketActivo: tickets.length });
}

export function elegirTicket(i: number) {
  cargar();
  const { tickets } = ticketsAbiertos(estado);
  if (i >= 0 && i < tickets.length) guardar({ ...estado, tickets, ticketActivo: i });
}

// F5: pasa al siguiente ticket abierto.
export function cambiarTicket() {
  cargar();
  const { tickets, activo } = ticketsAbiertos(estado);
  if (tickets.length > 1) guardar({ ...estado, tickets, ticketActivo: (activo + 1) % tickets.length });
}

// Cierra el ticket activo (después de cobrar o cancelar).
export function cerrarTicket() {
  cargar();
  const { tickets, activo } = ticketsAbiertos(estado);
  const resto = tickets.filter((_, i) => i !== activo);
  guardar({ ...estado, tickets: resto, ticketActivo: Math.max(0, Math.min(activo, resto.length - 1)) });
}

// ---------- Caja: entradas, salidas y corte ----------

export function movimientoCaja(tipo: "entrada" | "salida", monto: number, concepto: string) {
  cargar();
  if (!(monto > 0)) return;
  guardar({ ...estado, caja: [...estado.caja, { id: id(), fecha: ahora(), tipo, monto: redondear(monto), concepto: concepto.trim() }] });
}

export function turnoActual(e: Estado) {
  const ultimo = e.cortes.at(-1);
  return { desde: ultimo?.hasta ?? "1970-01-01T00:00:00.000Z", fondoInicial: e.fondoTurno ?? ultimo?.quedaEnCaja ?? 0, numero: (ultimo?.numero ?? 0) + 1 };
}

export function fijarFondo(monto: number) {
  cargar();
  guardar({ ...estado, fondoTurno: redondear(Math.max(monto, 0)) });
}

export function hacerCorte(efectivoContado: number, quedaEnCaja: number, nota: string): Corte {
  cargar();
  const t = turnoActual(estado);
  const hasta = ahora();
  const r = resumenTurno(estado.ventas, estado.caja, t.desde, hasta, t.fondoInicial, estado.abonos);
  const corte: Corte = {
    id: id(), numero: t.numero, desde: t.desde, hasta, fondoInicial: t.fondoInicial,
    ventas: r.neto, cantidadVentas: r.cantidad, ganancia: r.ganancia, porMedio: r.porMedio,
    entradas: r.entradas, salidas: r.salidas, efectivoEsperado: r.efectivoEsperado,
    efectivoContado: redondear(efectivoContado), diferencia: redondear(efectivoContado - r.efectivoEsperado),
    retiro: redondear(Math.max(efectivoContado - quedaEnCaja, 0)), quedaEnCaja: redondear(Math.min(quedaEnCaja, efectivoContado)), nota: nota.trim(),
  };
  guardar({ ...estado, cortes: [...estado.cortes, corte], fondoTurno: null });
  return corte;
}

// ---------- Inventario: compras y ajustes ----------

// Agregar inventario (compra a proveedor). Actualiza el costo con el de la factura.
export function agregarInventario(productoId: string, cantidad: number, costoUnit: number | null, proveedor: string, comprobante: string, nuevoPrecio: number | null) {
  cargar();
  const p = estado.productos.find((x) => x.id === productoId);
  if (!p || !(cantidad > 0)) return;
  const mov: MovimientoInv = {
    id: id(), fecha: ahora(), productoId, tipo: "compra", cantidad, stockAntes: p.stock, stockDespues: p.stock + cantidad,
    costoUnit: costoUnit ?? p.costo, proveedor: proveedor.trim(), comprobante: comprobante.trim(),
  };
  const nuevo: Producto = { ...p, stock: p.stock + cantidad, costo: costoUnit ?? p.costo, precio: nuevoPrecio ?? p.precio, actualizado: ahora() };
  guardar({ ...estado, productos: estado.productos.map((x) => (x.id === productoId ? nuevo : x)), movInv: [...estado.movInv, mov] });
}

// Ajuste: se cuenta lo que hay en el estante y el sistema corrige la diferencia.
export function ajustarInventario(productoId: string, stockContado: number, nota: string) {
  cargar();
  const p = estado.productos.find((x) => x.id === productoId);
  if (!p || stockContado === p.stock) return;
  const mov: MovimientoInv = {
    id: id(), fecha: ahora(), productoId, tipo: "ajuste", cantidad: stockContado - p.stock, stockAntes: p.stock, stockDespues: stockContado, nota: nota.trim(),
  };
  guardar({ ...estado, productos: estado.productos.map((x) => (x.id === productoId ? { ...x, stock: stockContado, actualizado: ahora() } : x)), movInv: [...estado.movInv, mov] });
}

export function proveedoresUsados(e: Estado): string[] {
  return [...new Set([...e.proveedores.map((p) => p.nombre), ...e.movInv.map((m) => m.proveedor).filter((x): x is string => !!x)])].sort();
}

// Ventas de ejemplo de los últimos 60 días, para ver el tablero con datos.
export function cargarVentasDeEjemplo() {
  cargar();
  if (estado.ventas.length || !estado.productos.length) return;
  const simples = estado.productos.filter((p) => p.activo);
  const porId = new Map(estado.productos.map((p) => [p.id, p]));
  let n = 0;
  const ventas: Venta[] = [];
  const clientes: Cliente[] = estado.clientes.length ? estado.clientes : ["Guille Capello", "Diego Frente", "Emi"].map((nombre, i) => ({
    id: id(), folio: i + 1, nombre, telefono: "", email: "", domicilio: "", notas: "Cliente de ejemplo", credito: true, limite: 0, activo: true,
  }));
  const medios: Pago["medio"][] = ["efectivo", "efectivo", "transferencia", "mp_qr", "mp_tarjeta", "payway_debito", "payway_credito"];
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let d = 60; d >= 1; d--) {
    const cant = 4 + Math.floor(azar() * (new Date(Date.now() - d * 864e5).getDay() >= 5 ? 14 : 8));
    for (let k = 0; k < cant; k++) {
      const f = new Date(Date.now() - d * 864e5);
      f.setHours(10 + Math.floor(azar() * 11), Math.floor(azar() * 60));
      const its: ItemVenta[] = [];
      for (let j = 0; j < 1 + Math.floor(azar() * 3); j++) {
        const p = simples[Math.floor(azar() * simples.length)];
        if (its.some((x) => x.productoId === p.id)) continue;
        const costo = p.componentes?.length ? p.componentes.reduce((s, c) => s + (porId.get(c.productoId)?.costo ?? 0) * c.cantidad, 0) : p.costo;
        its.push({ productoId: p.id, codigo: p.codigo, nombre: p.nombre, cantidad: 1 + Math.floor(azar() * 2), precioUnit: p.precio, costoUnit: costo, descuento: azar() < 0.1 ? { tipo: "%", valor: 10 } : null });
      }
      const t = calcularTotales(its, null);
      const r = azar();
      const cliente = r < 0.15 ? clientes[Math.floor(azar() * clientes.length)] : undefined;
      const medio = cliente && r < 0.06 ? "credito" : medios[Math.floor(azar() * medios.length)];
      ventas.push({ id: id(), numero: ++n, fecha: f.toISOString(), items: its, descuentoGeneral: null, subtotal: t.subtotal, total: t.total,
        pagos: [{ medio, monto: t.total }], vuelto: 0, anulada: false, ...(cliente ? { clienteId: cliente.id } : {}) });
    }
  }
  ventas.sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach((v, i) => (v.numero = i + 1));
  guardar({ ...estado, ventas, clientes });
}

// ---------- Clientes y créditos ----------

export type DatosCliente = Omit<Cliente, "id" | "folio" | "activo">;

export function guardarCliente(datos: DatosCliente, idExistente?: string): { ok: true; cliente: Cliente } | { ok: false; error: string } {
  cargar();
  const nombre = datos.nombre.trim();
  if (!nombre) return { ok: false, error: "Falta el nombre del cliente." };
  const previo = estado.clientes.find((c) => c.id === idExistente);
  const cliente: Cliente = {
    ...datos, nombre, limite: Math.max(datos.limite || 0, 0),
    id: previo?.id ?? id(), folio: previo?.folio ?? (Math.max(0, ...estado.clientes.map((c) => c.folio)) + 1), activo: true,
  };
  const clientes = previo ? estado.clientes.map((c) => (c.id === previo.id ? cliente : c)) : [...estado.clientes, cliente];
  guardar({ ...estado, clientes });
  return { ok: true, cliente };
}

// Solo se elimina si no debe nada; si tiene historial queda inactivo.
export function eliminarCliente(clienteId: string): string | null {
  cargar();
  if (saldo(estado, clienteId) > 0) return "No se puede eliminar: el cliente tiene saldo pendiente.";
  guardar({ ...estado, clientes: estado.clientes.map((c) => (c.id === clienteId ? { ...c, activo: false } : c)) });
  return null;
}

export function asignarCliente(clienteId: string | undefined) {
  actualizarTicket({ clienteId });
}

export function registrarAbono(clienteId: string, monto: number, medio: Abono["medio"], nota: string) {
  cargar();
  if (!(monto > 0)) return;
  guardar({ ...estado, abonos: [...estado.abonos, { id: id(), fecha: ahora(), clienteId, monto: redondear(monto), medio, nota: nota.trim() }] });
}

export const saldo = (e: Estado, clienteId: string) => saldoCliente(clienteId, e.ventas, e.abonos, e.clientes.find((c) => c.id === clienteId));

// Devolución parcial: vuelve el stock de lo devuelto y registra cómo se reintegró la plata.
export function devolverProductos(ventaId: string, cantidades: Record<string, number>, medio: Pago["medio"], nota: string) {
  cargar();
  const venta = estado.ventas.find((v) => v.id === ventaId);
  if (!venta || venta.anulada) return null;
  const items = armarDevolucion(venta, cantidades);
  if (!items.length) return null;
  const dev = { id: id(), fecha: ahora(), items, monto: redondear(items.reduce((s, i) => s + i.monto, 0)), medio, nota: nota.trim() };
  const { productos, movs } = moverStock(items.map((i) => ({ productoId: i.productoId, codigo: "", nombre: i.nombre, cantidad: i.cantidad, precioUnit: 0, costoUnit: 0, descuento: null })), +1, "devolucion", venta.numero);
  guardar({
    ...estado,
    productos,
    ventas: estado.ventas.map((v) => (v.id === ventaId ? { ...v, devoluciones: [...(v.devoluciones ?? []), dev] } : v)),
    movInv: [...estado.movInv, ...movs],
  });
  return dev;
}

// ---------- Proveedores ----------

export function guardarProveedor(datos: Omit<Proveedor, "id">, idExistente?: string): string | null {
  cargar();
  const nombre = datos.nombre.trim();
  if (!nombre) return "Falta el nombre.";
  if (estado.proveedores.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase() && p.id !== idExistente)) return "Ya existe un proveedor con ese nombre.";
  const prov: Proveedor = { ...datos, nombre, id: idExistente ?? id() };
  const anterior = estado.proveedores.find((p) => p.id === idExistente);
  // Si cambia el nombre, se actualiza en el historial de compras.
  const movInv = anterior && anterior.nombre !== nombre ? estado.movInv.map((m) => (m.proveedor === anterior.nombre ? { ...m, proveedor: nombre } : m)) : estado.movInv;
  guardar({ ...estado, movInv, proveedores: anterior ? estado.proveedores.map((p) => (p.id === idExistente ? prov : p)) : [...estado.proveedores, prov] });
  return null;
}

// Lista de compras: queda guardada hasta que se vacía.
export function fijarListaCompras(lista: Map<string, number>) {
  cargar();
  guardar({ ...estado, listaCompras: [...lista.entries()].map(([productoId, cantidad]) => ({ productoId, cantidad })) });
}
