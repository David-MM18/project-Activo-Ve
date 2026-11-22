export function numero(valor: unknown): number {
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) ? n : 0;
}

export function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}
