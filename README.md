# Tijuana · Punto de venta

Sistema propio de ventas e inventario para la vinoteca. Reemplaza a Eleventa.

## Módulos (mismo orden y teclas que Eleventa)
- **F1 Ventas** (pantalla inicial): código o nombre + Enter, `INS` Varios / `Ctrl+P` artículo común, `F10` buscar, `F7` entradas y `F8` salidas de efectivo, `DEL` borrar artículo, `F9` verificador de precios, `F5` cambiar de ticket, `F6` dejar pendiente y abrir otro, asignar cliente, `F12` cobrar. Tocando el total: descuento general; tocando un renglón: cantidad o descuento de ese producto. Reimprimir último ticket y ventas del día/devoluciones.
- **F2 Créditos**: estado de cuenta por cliente, abonos y liquidación, reporte de saldos.
- **Clientes**: alta, edición, crédito autorizado con límite opcional, exportar.
- **F3 Productos**: un ítem por variedad, códigos internos EAN-13 (prefijo 20), kits que descuentan stock de cada componente, importar planilla.
- **F4 Inventario**: agregar (compra con proveedor y costo), ajustes, productos bajos, reporte de inventario, reporte de movimientos y kardex.
- **Compras**: compras sugeridas según el ritmo de venta, lista de compras para WhatsApp, proveedores e histórico (evolución del costo por producto y por factura).
- **Corte**: corte de cajero (cierra el turno) y corte del día; dinero en caja, ventas por forma de pago y por departamento, pagos de créditos.
- **Reportes**: tablero interactivo con índices comparados contra el período anterior, ventas y ganancia por día, por departamento, por medio de pago, por cliente, mapa de horarios, ranking de productos e indicadores de inventario (días de stock, rotación, plata parada).
- Pendientes: **Configuración** (llega con la base en la nube y los usuarios) y **Facturas** (ARCA, más adelante).

Por ahora los datos se guardan en el navegador (modo prueba). El paso siguiente es la base de datos en la nube (Supabase), con usuarios y permisos.

## Para desarrollar
```
npm install
npm run dev     # http://localhost:3000
npm test        # pruebas de la lógica
npm run build
```
