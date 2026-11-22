export function availableLoad(maxKg: number, loadedKg: number) {
  if (!Number.isFinite(maxKg) || !Number.isFinite(loadedKg) || maxKg <= 0 || loadedKg < 0 || loadedKg > maxKg) return null;
  const kg = maxKg - loadedKg;
  return { kg, percent: (kg / maxKg) * 100 };
}