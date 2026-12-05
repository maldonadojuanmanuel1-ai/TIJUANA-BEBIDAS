# Tijuana · Punto de venta

Sistema propio de ventas e inventario para la vinoteca. Reemplaza a Eleventa.

## Qué hay en esta versión (Fase 0)
- **Venta** (pantalla inicial): escanear o buscar, total, descuento por producto o general, cobro con 6 medios de pago y pago mixto, vuelto.
- **Productos**: alta y edición, un ítem por variedad, códigos internos EAN-13 (prefijo 20) para lo que no tiene código, kits/promos que descuentan stock de cada componente.
- **Importar**: lee la planilla de carga (hojas "Carga" y "Kits y promos") o el Excel de Eleventa.
- **Ventas del día**: totales por medio de pago, ganancia estimada, anular venta.

Por ahora los datos se guardan en el navegador (modo prueba). El paso siguiente es la base de datos en la nube (Supabase), con usuarios y permisos.

## Para desarrollar
```
npm install
npm run dev     # http://localhost:3000
npm test        # pruebas de la lógica
npm run build
```
