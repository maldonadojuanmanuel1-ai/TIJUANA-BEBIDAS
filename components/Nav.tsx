"use client";
// Barra de módulos, como la de Eleventa: cada módulo con su tecla.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

const MODULOS = [
  { href: "/", nombre: "Ventas", tecla: "F1", icono: "🛒" },
  { href: "/creditos", nombre: "Créditos", tecla: "F2", icono: "📒" },
  { href: "/clientes", nombre: "Clientes", tecla: "", icono: "👥" },
  { href: "/productos", nombre: "Productos", tecla: "F3", icono: "🍷" },
  { href: "/inventario", nombre: "Inventario", tecla: "F4", icono: "📦" },
  { href: "/compras", nombre: "Compras", tecla: "", icono: "🚚" },
  { href: "/configuracion", nombre: "Configuración", tecla: "", icono: "⚙️", pendiente: "Se arma con la base en la nube (usuarios y permisos)" },
  { href: "/facturas", nombre: "Facturas", tecla: "", icono: "🧾", pendiente: "Facturación con ARCA: queda para más adelante" },
  { href: "/corte", nombre: "Corte", tecla: "", icono: "💵" },
  { href: "/reportes", nombre: "Reportes", tecla: "", icono: "📊" },
];

export function Nav() {
  const ruta = usePathname();
  const router = useRouter();

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (document.querySelector(".fondo-modal")) return;
      const m = MODULOS.find((x) => x.tecla === e.key && !x.pendiente);
      if (m) { e.preventDefault(); router.push(m.href); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [router]);

  return (
    <nav className="nav">
      <span className="marca">Tijuana</span>
      {MODULOS.map((m) => {
        const activo = m.href === "/" ? ruta === "/" || ruta.startsWith("/ventas") : ruta.startsWith(m.href);
        if (m.pendiente) return (
          <span key={m.href} className="modulo pendiente" title={m.pendiente}>
            <span className="icono">{m.icono}</span>{m.nombre}{m.tecla && <kbd>{m.tecla}</kbd>}
          </span>
        );
        return (
          <Link key={m.href} href={m.href} className={`modulo ${activo ? "activo" : ""}`}>
            <span className="icono">{m.icono}</span>{m.nombre}{m.tecla && <kbd>{m.tecla}</kbd>}
          </Link>
        );
      })}
      <span className="modo-prueba" title="Los datos se guardan solo en este navegador. Más adelante pasan a la nube.">Modo prueba</span>
    </nav>
  );
}
