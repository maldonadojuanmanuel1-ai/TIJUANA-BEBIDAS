// Tipos de datos del sistema.

export type Producto = {
  id: string;
  codigo: string; // código de barras (de fábrica o etiqueta interna)
  nombre: string; // ej: "Santa Julia Malbec 750ml"
  marca: string; // ej: "Santa Julia"
  variedad: string; // ej: "Malbec"
  tamano: string; // ej: "750ml"
  departamento: string; // ej: "Vinos tintos"
  costo: number;
  precio: number;
  stock: number;
  stockMinimo: number;
  activo: boolean;
  actualizado: string; // fecha ISO
  // Si tiene componentes es un kit/promo: al venderlo se descuenta el stock de cada componente.
  componentes?: Componente[];
};

export type Componente = { productoId: string; cantidad: number };

export type Descuento = { tipo: "%" | "$"; valor: number };

export type ItemVenta = {
  productoId: string;
  codigo: string;
  nombre: string;
  cantidad: number;
  precioUnit: number;
  costoUnit: number;
  descuento: Descuento | null;
};

export type MedioPago =
  | "efectivo"
  | "transferencia"
  | "mp_tarjeta"
  | "mp_qr"
  | "payway_debito"
  | "payway_credito"
  | "credito"; // a cuenta del cliente (fiado), como "A Crédito" en Eleventa

export const MEDIOS_PAGO: { id: MedioPago; nombre: string; atajo: string }[] = [
  { id: "efectivo", nombre: "Efectivo", atajo: "1" },
  { id: "transferencia", nombre: "Transferencia", atajo: "2" },
  { id: "mp_tarjeta", nombre: "Mercado Pago (tarjeta)", atajo: "3" },
  { id: "mp_qr", nombre: "Mercado Pago (QR)", atajo: "4" },
  { id: "payway_debito", nombre: "Payway débito", atajo: "5" },
  { id: "payway_credito", nombre: "Payway crédito", atajo: "6" },
  { id: "credito", nombre: "A crédito (cuenta cliente)", atajo: "7" },
];

export type Pago = { medio: MedioPago; monto: number };

export type Venta = {
  id: string;
  numero: number;
  fecha: string; // ISO
  items: ItemVenta[];
  descuentoGeneral: Descuento | null;
  subtotal: number; // suma de ítems con sus descuentos
  total: number; // con el descuento general
  pagos: Pago[];
  vuelto: number;
  anulada: boolean;
  clienteId?: string;
  devoluciones?: Devolucion[];
};

// Devolución de parte de un ticket: vuelve el stock y se le reintegra el dinero al cliente.
export type Devolucion = {
  id: string;
  fecha: string;
  items: { productoId: string; nombre: string; cantidad: number; monto: number; costo: number }[];
  monto: number;
  medio: MedioPago; // cómo se le devolvió la plata ("credito" = se descuenta de su cuenta)
  nota: string;
};

// Ticket abierto en la pantalla de venta. Como en Eleventa, se pueden tener
// varios a la vez (F6 "Pendiente") y pasar de uno a otro.
export type Ticket = { id: string; items: ItemVenta[]; descuentoGeneral: Descuento | null; clienteId?: string };

// Entradas y salidas de efectivo de la caja (F7 / F8 en Eleventa).
export type MovimientoCaja = { id: string; fecha: string; tipo: "entrada" | "salida"; monto: number; concepto: string };

// Corte de caja: cierra el turno y deja registro de lo que había que tener y lo que se contó.
export type Corte = {
  id: string;
  numero: number;
  desde: string; // ISO, inicio del turno
  hasta: string; // ISO, momento del corte
  fondoInicial: number;
  ventas: number; // total vendido (sin anuladas)
  cantidadVentas: number;
  ganancia: number;
  porMedio: Partial<Record<MedioPago, number>>;
  entradas: number;
  salidas: number;
  efectivoEsperado: number;
  efectivoContado: number;
  diferencia: number; // contado − esperado
  retiro: number; // lo que se lleva
  quedaEnCaja: number; // fondo del próximo turno
  nota: string;
};

// Movimientos de inventario (kardex): cada cambio de stock queda registrado.
export type TipoMovInv = "compra" | "ajuste" | "venta" | "anulacion" | "devolucion";
export type MovimientoInv = {
  id: string;
  fecha: string;
  productoId: string;
  tipo: TipoMovInv;
  cantidad: number; // + entra, − sale
  stockAntes: number;
  stockDespues: number;
  costoUnit?: number; // en compras: costo de la factura
  proveedor?: string;
  comprobante?: string;
  nota?: string;
  ventaNumero?: number;
};

// Clientes (con o sin crédito autorizado), como en Eleventa.
export type Cliente = {
  id: string;
  folio: number;
  nombre: string;
  telefono: string;
  email: string;
  domicilio: string;
  notas: string;
  credito: boolean; // tiene crédito autorizado
  limite: number; // 0 = sin límite
  activo: boolean;
  saldoInicial?: number; // deuda que trae de Eleventa al pasar al sistema nuevo
};

// Pago a cuenta de un cliente con crédito.
export type Abono = { id: string; fecha: string; clienteId: string; monto: number; medio: MedioPago; nota: string };

export type Proveedor = { id: string; nombre: string; telefono: string; contacto: string; notas: string };
