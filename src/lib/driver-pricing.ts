export function suggestedDriverFare(space: number): number {
  return Math.round(space * 2.1);
}

export function chosenDriverFare(space: number, custom: string | null): number | null {
  const amount = custom === null ? suggestedDriverFare(space) : Number(custom);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}