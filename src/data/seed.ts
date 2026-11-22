import { scoreBackhaul, scoreWorkshop } from '../lib/scoring'
import type { Backhaul, Facility, Technician, Workshop, WorkshopInput, BackhaulInput } from '../types'

export const INCIDENT_ID = 'INC-042'
export const HOURLY_COST_DEFAULT = 3600
export const DEMO_SPEED = 240
export const DOWNTIME_WITHOUT_PLATFORM_H = 72
export const DOWNTIME_WITH_PLATFORM_H = 24

const rawWorkshops: WorkshopInput[] = [
  {
    id: 'w1',
    name: 'Tornería Central',
    specialty: 'Tornería y fresado de precisión',
    etaHours: 18,
    distanceKm: 6,
    reliability: 0.96,
    capability: 0.99,
    availability: 0.95,
    missingInput: 'Bloque de acero AISI 4140 · ubicación: Caracas',
  },
  {
    id: 'w2',
    name: 'Metalmecánica Norte',
    specialty: 'Repuestos descontinuados',
    etaHours: 26,
    distanceKm: 14,
    reliability: 0.88,
    capability: 0.86,
    availability: 0.8,
  },
  {
    id: 'w3',
    name: 'Talleres Río',
    specialty: 'Mantenimiento industrial general',
    etaHours: 34,
    distanceKm: 21,
    reliability: 0.79,
    capability: 0.78,
    availability: 0.7,
  },
]

const rawBackhauls: BackhaulInput[] = [
  {
    id: 'b1',
    carrier: 'Transportes ARC',
    route: 'CAC→VLN',
    freePct: 0.4,
    etaHours: 4,
    referenceFare: 840,
    rating: 4.8,
  },
  {
    id: 'b2',
    carrier: 'Carga Unión',
    route: 'PC→VLN',
    freePct: 0.15,
    etaHours: 9,
    referenceFare: 700,
    rating: 4.3,
  },
]

export const workshops: Workshop[] = rawWorkshops.map((w) => ({ ...w, score: scoreWorkshop(w) }))
export const backhauls: Backhaul[] = rawBackhauls.map((b) => ({ ...b, score: scoreBackhaul(b) }))

export const facility: Facility = {
  name: 'Pulmón Valencia Sur',
  location: 'Zona Industrial, Valencia',
  holdHours: 6,
  pallets: 2,
  received: 100,
  stored: 65,
  consolidated: 35,
}

export const technician: Technician = {
  name: 'Ing. R. Mendoza',
  certification: 'ISO 9001 · Intervención en planta',
  etaHours: 1,
  specialty: 'Reductores y transmisión industrial',
}
