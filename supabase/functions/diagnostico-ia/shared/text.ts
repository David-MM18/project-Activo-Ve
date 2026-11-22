/**
 * Normalizacion y utilidades de texto usadas por matching y diagnostico.
 */

export function normalizar(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function contieneRaiz(
  textoNormalizado: string,
  termino: string,
): boolean {
  const limpio = normalizar(termino).replace(/[^a-z0-9]+/g, " ").trim();
  if (!limpio) return false;

  const raiz = limpio.replace(/(es|s)$/, "");
  return textoNormalizado.includes(limpio) ||
    (raiz.length >= 4 && textoNormalizado.includes(raiz));
}

export function texto(valor: unknown, fallback: string): string {
  return typeof valor === "string" && valor.trim() ? valor.trim() : fallback;
}

export function recortar(valor: string, max: number): string {
  return valor.length <= max ? valor : `${valor.slice(0, max - 1).trim()}…`;
}

export function detectarCrossDocking(textoNormalizado: string): boolean {
  return /cross[\s-]?docking|galpon(es)? pulmon|consolidaci/.test(
    textoNormalizado,
  );
}
