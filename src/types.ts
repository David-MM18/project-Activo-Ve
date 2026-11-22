// Contrato compartido. Dueño 0. Nadie lo modifica sin avisar al equipo.

export type Step =
  | 'idle'
  | 'incident'
  | 'workshop'
  | 'blocked'
  | 'backhaul'
  | 'transit'
  | 'crossdock'
  | 'install'
  | 'resolved'
  | 'dispatched'

export type TrackKey =
  | 'industria'
  | 'contratistas'
  | 'logistica'
  | 'inmobiliario'
  | 'rrhh'

export type RouteCode = 'CAC→VLN' | 'VLN→CAC' | 'VLN→PC' | 'PC→VLN'

export type NodeCode = 'PC' | 'VLN' | 'CAC'

export interface WorkshopInput {
  id: string
  name: string
  specialty: string
  etaHours: number
  distanceKm: number
  reliability: number
  capability: number
  availability: number
  missingInput?: string
}

export interface Workshop extends WorkshopInput {
  score: number
}

export interface BackhaulInput {
  id: string
  carrier: string
  route: RouteCode
  freePct: number
  etaHours: number
  referenceFare: number
  rating: number
}

export interface Backhaul extends BackhaulInput {
  score: number
}

export interface Facility {
  name: string
  location: string
  holdHours: number
  pallets: number
  received: number
  stored: number
  consolidated: number
}

export interface Technician {
  name: string
  certification: string
  etaHours: number
  specialty: string
}

export interface TimelineEvent {
  step: Step
  label: string
  track: TrackKey
  at: number
}

export interface PageMeta {
  track: string
  title: string
  hint: string
}

export interface ImpactSummary {
  avoidedCost: number
  hoursAvoided: number
  freightSaved: number
  activeTracks: TrackKey[]
}
