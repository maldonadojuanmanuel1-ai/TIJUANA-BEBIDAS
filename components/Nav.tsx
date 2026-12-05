"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", nombre: "Venta" },
  { href: "/productos", nombre: "Productos" },
  { href: "/ventas", nombre: "Ventas del día" },
];

export function Nav() {
  const ruta = usePathname();
  return (
    <nav className="nav">
      <span className="marca">🍷 Tijuana</span>
      {LINKS.map((l) => {
        const activo = l.href === "/" ? ruta === "/" : ruta.startsWith(l.href);
        return <Link key={l.href} href={l.href} className={activo ? "activo" : ""}>{l.nombre}</Link>;
      })}
      <span className="modo-prueba" title="Los datos se guardan solo en este navegador. Más adelante pasan a la nube.">Modo prueba</span>
    </nav>
  );
}
