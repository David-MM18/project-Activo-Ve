import type { BackhaulInput, RouteCode, WorkshopInput } from '../types'

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const round2 = (value: number) => Math.round(value * 100) / 100

export function scoreWorkshop(w: WorkshopInput): number {
  const etaScore = clamp(1 - w.etaHours / 24)
  const distanceScore = clamp(1 - w.distanceKm / 60)
  return round2(
    0.35 * w.capability +
      0.25 * etaScore +
      0.2 * distanceScore +
      0.1 * w.reliability +
      0.1 * w.availability,
  )
}

export function scoreBackhaul(b: BackhaulInput, target: RouteCode = 'CAC→VLN'): number {
  const timeScore = clamp(1 - b.etaHours / 12)
  const routeScore = b.route === target ? 1 : b.route === 'VLN→PC' ? 0.5 : 0.25
  return round2(
    0.4 * clamp(b.freePct) +
      0.3 * timeScore +
      0.2 * routeScore +
      0.1 * clamp(b.rating / 5),
  )
}

export function discountedFare(b: BackhaulInput, rate = 0.5): number {
  return Math.round(b.referenceFare * rate)
}

export function freightSaving(b: BackhaulInput): number {
  return b.referenceFare - discountedFare(b)
}
