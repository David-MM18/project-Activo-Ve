// Tasa del día Bs/USD. Hoy usa un valor de ejemplo; para conectar una API real
// (BCV u otra fuente) reemplaza el cuerpo de fetchDailyRate sin tocar las vistas.
export type DailyRate = { bsPerUsd: number; source: string; date: string };

export const sampleRate: DailyRate = {
  bsPerUsd: 236.45,
  source: "Tasa de ejemplo (BCV)",
  date: "22/11/2026",
};

export async function fetchDailyRate(): Promise<DailyRate> {
  return sampleRate;
}

export function toBs(usd: number, rate: DailyRate = sampleRate) {
  return usd * rate.bsPerUsd;
}

export function formatMoney(usd: number, currency: "USD" | "Bs", rate: DailyRate = sampleRate) {
  if (currency === "USD") return `$${usd.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`;
  return `Bs ${toBs(usd, rate).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
