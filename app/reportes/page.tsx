"use client";
// Reportes: tablero interactivo que cruza ventas e inventario.
// Cada indicador se compara con el período anterior de la misma duración,
// y tocar una barra filtra todo el tablero.
import { useMemo, useState, type ReactNode } from "react";
import { cargarVentasDeEjemplo, useDatos } from "@/lib/datos";
import { pesos } from "@/lib/dinero";
import {
  agrupar, claveDia, diasEntre, filtrarLineas, indicadores, indicadoresInventario, inicioDia, lineasDeVentas, sumarDias, variacion, type Filtro,
} from "@/lib/reportes";
import { MEDIOS_PAGO, type MedioPago } from "@/lib/tipos";

type Periodo = "hoy" | "semana" | "mes" | "mesAnt" | "30" | "anio" | "dia" | "periodo";
const PERIODOS: { id: Periodo; nombre: string }[] = [
  { id: "hoy", nombre: "Hoy" }, { id: "semana", nombre: "Semana actual" }, { id: "mes", nombre: "Mes actual" },
  { id: "mesAnt", nombre: "Mes anterior" }, { id: "30", nombre: "Últimos 30 días" }, { id: "anio", nombre: "Año actual" },
];
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const DIAS_SEM = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const leerFecha = (v: string) => { if (!v) return null; const [a, m, d] = v.split("-").map(Number); return new Date(a, m - 1, d); };
const nombreMedio = (m: string) => MEDIOS_PAGO.find((x) => x.id === m)?.nombre ?? m;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const compacto = (n: number) => new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(n);

function rango(p: Periodo, dia: Date, propio: [Date, Date]): [Date, Date] {
  const hoy = inicioDia(new Date());
  switch (p) {
    case "hoy": return [hoy, sumarDias(hoy, 1)];
    case "semana": return [sumarDias(hoy, -((hoy.getDay() + 6) % 7)), sumarDias(hoy, 1)]; // desde el lunes
    case "30": return [sumarDias(hoy, -29), sumarDias(hoy, 1)];
    case "anio": return [new Date(hoy.getFullYear(), 0, 1), sumarDias(hoy, 1)];
    case "periodo": return propio;
    case "mes": return [new Date(hoy.getFullYear(), hoy.getMonth(), 1), sumarDias(hoy, 1)];
    case "mesAnt": return [new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), new Date(hoy.getFullYear(), hoy.getMonth(), 1)];
    case "dia": return [dia, sumarDias(dia, 1)];
  }
}

export default function Reportes() {
  const { ventas, productos, clientes } = useDatos();
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [dia, setDia] = useState(() => inicioDia(new Date()));
  const [periodoPrevio, setPeriodoPrevio] = useState<Periodo>("semana");
  const [propio, setPropio] = useState<[Date, Date]>(() => { const h = inicioDia(new Date()); return [sumarDias(h, -6), sumarDias(h, 1)]; });
  const [departamento, setDepartamento] = useState("");
  const [medio, setMedio] = useState<MedioPago | "">("");
  const [orden, setOrden] = useState<"total" | "unidades" | "ganancia" | "margen">("total");

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const lineas = useMemo(() => lineasDeVentas(ventas, porId), [ventas, porId]);
  const [desde, hasta] = rango(periodo, dia, propio);
  const dias = diasEntre(desde, hasta);
  const filtro: Filtro = { desde, hasta, departamento, medio };
  const actual = useMemo(() => filtrarLineas(lineas, filtro), [lineas, desde.getTime(), hasta.getTime(), departamento, medio]); // eslint-disable-line react-hooks/exhaustive-deps
  const previo = useMemo(() => filtrarLineas(lineas, { ...filtro, desde: sumarDias(desde, -dias), hasta: desde }), [lineas, desde.getTime(), dias, departamento, medio]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = indicadores(actual, dias);
  const kp = indicadores(previo, dias);
  const inv = useMemo(() => indicadoresInventario(productos, actual, dias), [productos, actual, dias]);

  // Serie por hora (un día), por día, o por mes (períodos largos). Ventas y ganancia.
  const serie = useMemo(() => {
    type Punto = { clave: string; etiqueta: string; valor: number; ganancia: number; ventas: Set<string>; fecha?: Date };
    let puntos: Punto[];
    let claveDe: (d: Date) => string;
    if (dias === 1) {
      puntos = Array.from({ length: 24 }, (_, h) => ({ clave: `${h}`, etiqueta: `${h}h`, valor: 0, ganancia: 0, ventas: new Set<string>() }));
      claveDe = (d) => `${d.getHours()}`;
    } else if (dias > 92) {
      puntos = [];
      for (let d = new Date(desde.getFullYear(), desde.getMonth(), 1); d < hasta; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
        puntos.push({ clave: `${d.getFullYear()}-${d.getMonth()}`, etiqueta: `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, valor: 0, ganancia: 0, ventas: new Set<string>() });
      claveDe = (d) => `${d.getFullYear()}-${d.getMonth()}`;
    } else {
      puntos = Array.from({ length: dias }, (_, i) => {
        const d = sumarDias(desde, i);
        return { clave: claveDia(d), fecha: d, etiqueta: `${DIAS_SEM[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`, valor: 0, ganancia: 0, ventas: new Set<string>() };
      });
      claveDe = claveDia;
    }
    const idx = new Map(puntos.map((x, i) => [x.clave, i]));
    for (const l of actual) {
      const i = idx.get(claveDe(l.fecha));
      if (i !== undefined) { puntos[i].valor += l.neto; puntos[i].ganancia += l.neto - l.costo; puntos[i].ventas.add(l.venta.id); }
    }
    if (dias === 1) {
      const usadas = puntos.filter((h) => h.valor > 0).map((h) => +h.clave);
      puntos = puntos.slice(Math.min(10, ...usadas), Math.max(20, ...usadas) + 1);
    }
    return puntos.map((x) => ({ ...x, detalle: `${x.ventas.size} tickets` }));
  }, [actual, dias, desde.getTime(), hasta.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const porCliente = useMemo(() => {
    const m = new Map<string, { total: number; ganancia: number; ventas: Set<string> }>();
    for (const l of actual) {
      const k = l.venta.clienteId ?? "";
      const g = m.get(k) ?? { total: 0, ganancia: 0, ventas: new Set<string>() };
      g.total += l.neto; g.ganancia += l.neto - l.costo; g.ventas.add(l.venta.id);
      m.set(k, g);
    }
    return [...m.entries()].map(([id, g]) => ({ id, nombre: id ? clientes.find((c) => c.id === id)?.nombre ?? "?" : "Mostrador (sin cliente)", ...g })).sort((a, b) => b.total - a.total);
  }, [actual, clientes]);

  const deptos = useMemo(() => agrupar(lineasDeVentas(ventas, porId).filter((l) => l.fecha >= desde && l.fecha < hasta && (!medio || l.venta.pagos.some((p) => p.medio === medio))), (l) => l.departamento).sort((a, b) => b.total - a.total), [ventas, porId, desde.getTime(), hasta.getTime(), medio]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalDeptos = deptos.reduce((s, d) => s + d.total, 0);

  const medios = useMemo(() => {
    const m = new Map<string, { total: number; ventas: number }>();
    const vistas = new Set<string>();
    for (const l of filtrarLineas(lineas, { ...filtro, medio: "" })) {
      if (vistas.has(l.venta.id)) continue;
      vistas.add(l.venta.id);
      for (const p of l.venta.pagos) {
        const g = m.get(p.medio) ?? { total: 0, ventas: 0 };
        g.total += p.monto - (p.medio === "efectivo" ? l.venta.vuelto : 0); g.ventas++;
        m.set(p.medio, g);
      }
    }
    return [...m.entries()].map(([id, g]) => ({ id: id as MedioPago, ...g })).sort((a, b) => b.total - a.total);
  }, [lineas, desde.getTime(), hasta.getTime(), departamento]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalMedios = medios.reduce((s, m) => s + m.total, 0);

  const mapaCalor = useMemo(() => {
    const celdas = new Map<string, number>();
    for (const l of actual) { const c = `${l.fecha.getDay()}-${l.fecha.getHours()}`; celdas.set(c, (celdas.get(c) ?? 0) + l.neto); }
    return celdas;
  }, [actual]);
  const maxCalor = Math.max(1, ...mapaCalor.values());

  const top = useMemo(() => agrupar(actual, (l) => l.nombre).sort((a, b) => b[orden] - a[orden]).slice(0, 15), [actual, orden]);

  const elegirPeriodo = (p: Periodo) => { setPeriodo(p); if (p !== "dia") setPeriodoPrevio(p); };

  if (!ventas.length) {
    return (
      <div className="pagina">
        <h1>Reportes</h1>
        <div className="vacio">
          <p>Todavía no hay ventas para analizar.</p>
          {productos.length > 0 && <p><button className="primario" onClick={cargarVentasDeEjemplo}>Cargar 60 días de ventas de ejemplo</button></p>}
          <p className="tenue">Las ventas de ejemplo son inventadas, solo para ver cómo funciona el tablero en modo prueba.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pagina tablero">
      <div className="encabezado">
        <h1>Reportes <small>{desde.toLocaleDateString("es-AR")} al {sumarDias(hasta, -1).toLocaleDateString("es-AR")} · comparado con los {dias} días anteriores</small></h1>
      </div>

      <div className="filtros-tablero">
        <div className="segmentos">
          {PERIODOS.map((p) => <button key={p.id} className={periodo === p.id ? "activo" : ""} onClick={() => elegirPeriodo(p.id)}>{p.nombre}</button>)}
          <button className={periodo === "periodo" ? "activo" : ""} onClick={() => setPeriodo("periodo")}>Período…</button>
        </div>
        {periodo === "periodo" && (
          <span className="periodo">
            del <input type="date" value={claveDia(propio[0])} onChange={(e) => { const d = leerFecha(e.target.value); if (d) setPropio([d, propio[1] > d ? propio[1] : sumarDias(d, 1)]); }} />
            al <input type="date" value={claveDia(sumarDias(propio[1], -1))} onChange={(e) => { const d = leerFecha(e.target.value); if (d) setPropio([propio[0] < sumarDias(d, 1) ? propio[0] : d, sumarDias(d, 1)]); }} />
          </span>
        )}
        <select value={departamento} onChange={(e) => setDepartamento(e.target.value)}>
          <option value="">Todos los departamentos</option>
          {deptos.map((d) => <option key={d.clave}>{d.clave}</option>)}
        </select>
        <select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago | "")}>
          <option value="">Todos los medios de pago</option>
          {MEDIOS_PAGO.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
      </div>
      {(departamento || medio || periodo === "dia") && (
        <div className="chips">
          Filtrando:
          {periodo === "dia" && <button onClick={() => setPeriodo(periodoPrevio)}>{dia.toLocaleDateString("es-AR")} ✕</button>}
          {departamento && <button onClick={() => setDepartamento("")}>{departamento} ✕</button>}
          {medio && <button onClick={() => setMedio("")}>{nombreMedio(medio)} ✕</button>}
        </div>
      )}

      <div className="kpis">
        <Kpi titulo="Ventas" valor={pesos(k.total)} v={variacion(k.total, kp.total)} />
        <Kpi titulo="Tickets" valor={String(k.ventas)} v={variacion(k.ventas, kp.ventas)} />
        <Kpi titulo="Ticket promedio" valor={pesos(k.ticketPromedio)} v={variacion(k.ticketPromedio, kp.ticketPromedio)} />
        <Kpi titulo="Unidades por ticket" valor={k.unidadesPorTicket.toFixed(1)} v={variacion(k.unidadesPorTicket, kp.unidadesPorTicket)} />
        <Kpi titulo="Ganancia bruta" valor={pesos(k.ganancia)} v={variacion(k.ganancia, kp.ganancia)} />
        <Kpi titulo="Margen" valor={pct(k.margen)} pp={k.margen - kp.margen} ayuda="Ganancia sobre el precio de venta" />
        <Kpi titulo="Descuentos" valor={pesos(k.descuentos)} sub={`${pct(k.descuentoPct)} de lo vendido`} v={variacion(k.descuentos, kp.descuentos)} invertido />
        <Kpi titulo="Venta diaria" valor={pesos(k.ventaDiaria)} v={variacion(k.ventaDiaria, kp.ventaDiaria)} />
      </div>

      <div className="kpis inv">
        <Kpi titulo="Stock al costo" valor={pesos(inv.valorCosto)} sub={`${pesos(inv.valorVenta)} a precio de venta`} />
        <Kpi titulo="Días de inventario" valor={Number.isFinite(inv.diasInventario) ? `${Math.round(inv.diasInventario)} días` : "—"} ayuda="Cuánto dura el stock al ritmo de venta de este período" />
        <Kpi titulo="Rotación anual" valor={`${inv.rotacionAnual.toFixed(1)} veces`} ayuda="Cuántas veces se vende el stock completo en un año a este ritmo" />
        <Kpi titulo="Plata parada" valor={pesos(inv.sinVentas.reduce((s, f) => s + f.producto.stock * f.producto.costo, 0))} sub={`${inv.sinVentas.length} productos sin ventas`} />
      </div>

      <div className="grilla">
        <Panel titulo={dias === 1 ? "Ventas y ganancia por hora" : dias > 92 ? "Ventas y ganancia por mes" : "Ventas y ganancia por día"} nota={dias > 1 && dias <= 92 ? "Tocá un día para verlo solo" : undefined} ancho>
          <Columnas datos={serie} onClick={dias > 1 && dias <= 92 ? (x) => { const f = (x as { fecha?: Date }).fecha; if (f) { setDia(f); setPeriodo("dia"); } } : undefined} />
        </Panel>

        <Panel titulo="Por departamento" nota="Tocá para filtrar">
          <Barras filas={deptos.map((d) => ({ id: d.clave, nombre: d.clave, valor: d.total, texto: `${pesos(d.total)} · ${pct(totalDeptos ? d.total / totalDeptos : 0)}`, sub: `margen ${pct(d.margen)} · ${d.unidades} u.` }))}
            activo={departamento} onClick={(id) => setDepartamento(departamento === id ? "" : id)} />
        </Panel>

        <Panel titulo="Por medio de pago" nota="Tocá para filtrar">
          <Barras filas={medios.map((m) => ({ id: m.id, nombre: nombreMedio(m.id), valor: m.total, texto: `${pesos(m.total)} · ${pct(totalMedios ? m.total / totalMedios : 0)}`, sub: `${m.ventas} cobros` }))}
            activo={medio} onClick={(id) => setMedio(medio === id ? "" : (id as MedioPago))} />
        </Panel>

        <Panel titulo="Ventas por cliente" nota="Clientes asignados en la venta">
          <Barras filas={porCliente.slice(0, 8).map((c) => ({ id: c.id || "-", nombre: c.nombre, valor: c.total, texto: pesos(c.total), sub: `${c.ventas.size} compras · ganancia ${pesos(c.ganancia)}` }))} activo="" onClick={() => {}} />
        </Panel>

        <Panel titulo="¿Cuándo se vende?" nota="Día de la semana y hora">
          <div className="calor" title="Más oscuro = más ventas">
            <div />
            {Array.from({ length: 13 }, (_, i) => <div key={i} className="calor-h">{10 + i}</div>)}
            <div className="calor-h">Total</div>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Fila key={d}>
                <div className="calor-d">{DIAS_SEM[d]}</div>
                {Array.from({ length: 13 }, (_, i) => {
                  const v = mapaCalor.get(`${d}-${10 + i}`) ?? 0;
                  return <div key={i} className="calor-c" style={{ background: v ? `rgba(123,30,58,${0.12 + 0.88 * (v / maxCalor)})` : undefined }} title={`${DIAS_SEM[d]} ${10 + i}h: ${pesos(v)}`} />;
                })}
                <div className="calor-t">{compacto([...mapaCalor.entries()].filter(([k]) => k.startsWith(`${d}-`)).reduce((s, [, v]) => s + v, 0))}</div>
              </Fila>
            ))}
          </div>
        </Panel>

        <Panel titulo="Productos más vendidos" ancho>
          <div className="segmentos chico">
            {(["total", "unidades", "ganancia", "margen"] as const).map((o) => (
              <button key={o} className={orden === o ? "activo" : ""} onClick={() => setOrden(o)}>
                {{ total: "Por ventas", unidades: "Por unidades", ganancia: "Por ganancia", margen: "Por margen" }[o]}
              </button>
            ))}
          </div>
          <table className="tabla">
            <thead><tr><th>Producto</th><th className="num">Unidades</th><th className="num">Ventas</th><th className="num">Ganancia</th><th className="num">Margen</th><th className="num">% de las ventas</th></tr></thead>
            <tbody>{top.map((t) => (
              <tr key={t.clave}><td>{t.clave}</td><td className="num">{t.unidades}</td><td className="num">{pesos(t.total)}</td><td className="num">{pesos(t.ganancia)}</td>
                <td className={`num ${t.margen < 0.25 ? "bajo" : ""}`}>{pct(t.margen)}</td><td className="num">{pct(k.total ? t.total / k.total : 0)}</td></tr>
            ))}</tbody>
          </table>
        </Panel>

        <Panel titulo="Se están por agotar" nota="Menos de 14 días de stock al ritmo actual">
          {inv.porAgotarse.length === 0 ? <p className="tenue">Nada por ahora.</p> : (
            <table className="tabla"><tbody>{inv.porAgotarse.slice(0, 10).map((f) => (
              <tr key={f.producto.id}><td>{f.producto.nombre}</td><td className="num">stock {f.producto.stock}</td><td className="num bajo">{f.cobertura < 1 ? "hoy" : `${Math.round(f.cobertura)} días`}</td></tr>
            ))}</tbody></table>
          )}
        </Panel>

        <Panel titulo="Sin ventas en el período" nota="Stock que no se movió (ordenado por plata parada)">
          {inv.sinVentas.length === 0 ? <p className="tenue">Todo lo que hay en stock se vendió al menos una vez.</p> : (
            <table className="tabla"><tbody>{inv.sinVentas.slice(0, 10).map((f) => (
              <tr key={f.producto.id}><td>{f.producto.nombre}</td><td className="num">stock {f.producto.stock}</td><td className="num">{pesos(f.producto.stock * f.producto.costo)}</td></tr>
            ))}</tbody></table>
          )}
        </Panel>
      </div>
    </div>
  );
}

const Fila = ({ children }: { children: ReactNode }) => <>{children}</>;

function Kpi({ titulo, valor, v, pp, sub, ayuda, invertido }: { titulo: string; valor: string; v?: number | null; pp?: number; sub?: string; ayuda?: string; invertido?: boolean }) {
  let cambio: ReactNode = null;
  if (v !== undefined && v !== null) {
    const bueno = invertido ? v < 0 : v > 0;
    cambio = <span className={`cambio ${Math.abs(v) < 0.005 ? "" : bueno ? "sube" : "baja"}`}>{v > 0 ? "▲" : v < 0 ? "▼" : "="} {Math.abs(Math.round(v * 100))}%</span>;
  } else if (pp !== undefined) {
    cambio = <span className={`cambio ${Math.abs(pp) < 0.005 ? "" : pp > 0 ? "sube" : "baja"}`}>{pp > 0 ? "▲" : pp < 0 ? "▼" : "="} {Math.abs(Math.round(pp * 100))} pts</span>;
  } else if (v === null) {
    cambio = <span className="cambio">sin datos para comparar</span>;
  }
  return (
    <div className="kpi" title={ayuda}>
      <span>{titulo}</span>
      <b>{valor}</b>
      {cambio}
      {sub && <small>{sub}</small>}
    </div>
  );
}

function Panel({ titulo, nota, ancho, children }: { titulo: string; nota?: string; ancho?: boolean; children: ReactNode }) {
  return (
    <section className={`panel ${ancho ? "ancho" : ""}`}>
      <div className="panel-titulo"><h2>{titulo}</h2>{nota && <small>{nota}</small>}</div>
      {children}
    </section>
  );
}

function Columnas<T extends { clave: string; etiqueta: string; valor: number; ganancia: number; detalle: string }>({ datos, onClick }: { datos: T[]; onClick?: (x: T) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...datos.map((d) => d.valor));
  const cada = Math.ceil(datos.length / 15);
  return (
    <>
      <div className="leyenda"><span><i className="serie-v" /> Ventas</span><span><i className="serie-g" /> Ganancia</span></div>
      <div className="columnas">
        <div className="col-eje"><span>{compacto(max)}</span><span>{compacto(max / 2)}</span><span>0</span></div>
        <div className="col-area" onMouseLeave={() => setHover(null)}>
          {datos.map((d, i) => (
            <button key={d.clave} className={`col ${hover === i ? "hover" : ""}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => onClick?.(d)} aria-label={`${d.etiqueta}: ventas ${pesos(d.valor)}, ganancia ${pesos(d.ganancia)}`}>
              <span className="col-par">
                <span className="col-barra" style={{ height: `${(d.valor / max) * 100}%` }} />
                <span className="col-barra ganancia" style={{ height: `${(Math.max(d.ganancia, 0) / max) * 100}%` }} />
              </span>
              <span className="col-etq">{i % cada === 0 ? d.etiqueta : ""}</span>
            </button>
          ))}
          {hover !== null && datos[hover] && (
            <div className="tooltip" style={{ left: `${Math.min(Math.max(((hover + 0.5) / datos.length) * 100, 8), 92)}%` }}>
              <b>{datos[hover].etiqueta}</b>
              <span>Ventas {pesos(datos[hover].valor)}</span>
              <span>Ganancia {pesos(datos[hover].ganancia)}{datos[hover].valor > 0 && ` (${pct(datos[hover].ganancia / datos[hover].valor)})`}</span>
              <small>{datos[hover].detalle}</small>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Barras({ filas, activo, onClick }: { filas: { id: string; nombre: string; valor: number; texto: string; sub: string }[]; activo: string; onClick: (id: string) => void }) {
  const max = Math.max(1, ...filas.map((f) => f.valor));
  if (!filas.length) return <p className="tenue">Sin ventas con este filtro.</p>;
  return (
    <div className="barras">
      {filas.map((f) => (
        <button key={f.id} className={`barra ${activo === f.id ? "activo" : ""} ${activo && activo !== f.id ? "apagada" : ""}`} onClick={() => onClick(f.id)}>
          <span className="barra-nombre">{f.nombre}</span>
          <span className="barra-pista"><span style={{ width: `${(f.valor / max) * 100}%` }} /></span>
          <span className="barra-valor">{f.texto}<small>{f.sub}</small></span>
        </button>
      ))}
    </div>
  );
}
