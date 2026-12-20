// Cálculos de caja y corte (sin guardar nada: se pueden probar solos).
import { redondear } from "./dinero";
import type { Abono, MedioPago, MovimientoCaja, Venta } from "./tipos";

export const costoVenta = (v: Venta) => redondear(v.items.reduce((s, it) => s + it.costoUnit * it.cantidad, 0));

// Lo que entró por cada medio de pago (el vuelto se descuenta del efectivo).
export function porMedioDePago(ventas: Venta[]): Partial<Record<MedioPago, number>> {
  const out: Partial<Record<MedioPago, number>> = {};
  for (const v of ventas) {
    if (v.anulada) continue;
    for (const p of v.pagos) out[p.medio] = redondear((out[p.medio] ?? 0) + p.monto);
    if (v.vuelto) out.efectivo = redondear((out.efectivo ?? 0) - v.vuelto);
  }
  return out;
}

export function resumenTurno(ventas: Venta[], movimientos: MovimientoCaja[], desde: string, hasta: string, fondoInicial: number, abonos: Abono[] = []) {
  const dentro = (f: string) => f > desde && f <= hasta;
  const vs = ventas.filter((v) => !v.anulada && dentro(v.fecha));
  const movs = movimientos.filter((m) => dentro(m.fecha));
  const porMedio = porMedioDePago(vs);
  const total = redondear(vs.reduce((s, v) => s + v.total, 0));
  const entradas = redondear(movs.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.monto, 0));
  const salidas = redondear(movs.filter((m) => m.tipo === "salida").reduce((s, m) => s + m.monto, 0));
  const efectivoVentas = porMedio.efectivo ?? 0;
  const abonosTurno = abonos.filter((a) => dentro(a.fecha));
  const abonosEfectivo = redondear(abonosTurno.filter((a) => a.medio === "efectivo").reduce((s, a) => s + a.monto, 0));
  return {
    ventas: vs,
    movimientos: movs,
    total,
    cantidad: vs.length,
    ganancia: redondear(total - vs.reduce((s, v) => s + costoVenta(v), 0)),
    porMedio,
    entradas,
    salidas,
    efectivoVentas,
    abonos: abonosTurno,
    abonosEfectivo,
    abonosTotal: redondear(abonosTurno.reduce((s, a) => s + a.monto, 0)),
    efectivoEsperado: redondear(fondoInicial + efectivoVentas + abonosEfectivo + entradas - salidas),
  };
}

// Saldo de la cuenta de un cliente: lo comprado a crédito menos lo que pagó.
export function saldoCliente(clienteId: string, ventas: Venta[], abonos: Abono[]): number {
  const fiado = ventas.filter((v) => !v.anulada && v.clienteId === clienteId)
    .reduce((s, v) => s + v.pagos.filter((p) => p.medio === "credito").reduce((a, p) => a + p.monto, 0), 0);
  const pagado = abonos.filter((a) => a.clienteId === clienteId).reduce((s, a) => s + a.monto, 0);
  return redondear(fiado - pagado);
}
