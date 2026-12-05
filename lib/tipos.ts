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
  | "payway_credito";

export const MEDIOS_PAGO: { id: MedioPago; nombre: string; atajo: string }[] = [
  { id: "efectivo", nombre: "Efectivo", atajo: "1" },
  { id: "transferencia", nombre: "Transferencia", atajo: "2" },
  { id: "mp_tarjeta", nombre: "Mercado Pago (tarjeta)", atajo: "3" },
  { id: "mp_qr", nombre: "Mercado Pago (QR)", atajo: "4" },
  { id: "payway_debito", nombre: "Payway débito", atajo: "5" },
  { id: "payway_credito", nombre: "Payway crédito", atajo: "6" },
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
};
