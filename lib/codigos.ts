// Códigos de barras internos EAN-13. El prefijo 20 está reservado para uso
// dentro del comercio, así que no choca con códigos de fábrica.

export function digitoControlEan13(doce: string): number {
  let suma = 0;
  for (let i = 0; i < 12; i++) suma += Number(doce[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (suma % 10)) % 10;
}

export function codigoInterno(numero: number): string {
  const doce = "20" + String(numero).padStart(10, "0");
  return doce + digitoControlEan13(doce);
}

export function esEan13Valido(codigo: string): boolean {
  return /^\d{13}$/.test(codigo) && digitoControlEan13(codigo) === Number(codigo[12]);
}

// Siguiente código interno libre según los que ya existen.
export function siguienteCodigoInterno(existentes: string[]): string {
  let max = 0;
  for (const c of existentes) {
    if (/^20\d{11}$/.test(c)) max = Math.max(max, Number(c.slice(2, 12)));
  }
  return codigoInterno(max + 1);
}
