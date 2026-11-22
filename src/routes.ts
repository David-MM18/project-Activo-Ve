import type { Step, TrackKey } from './types'

export interface FlowItem {
  step: Step
  path: string
  owner: string
  track: TrackKey
}

/** Fuente de verdad del orden del demo. 9 pasos + idle = 10 hitos. */
export const FLUJO: FlowItem[] = [
  { step: 'incident', path: '/industria', owner: 'Industria', track: 'industria' },
  { step: 'workshop', path: '/contratistas', owner: 'Contratistas', track: 'contratistas' },
  { step: 'blocked', path: '/contratistas', owner: 'Contratistas', track: 'contratistas' },
  { step: 'backhaul', path: '/logistica', owner: 'Logística', track: 'logistica' },
  { step: 'transit', path: '/logistica', owner: 'Logística', track: 'logistica' },
  { step: 'crossdock', path: '/cross-dock', owner: 'Bienes Raíces', track: 'inmobiliario' },
  { step: 'install', path: '/rrhh', owner: 'RRHH', track: 'rrhh' },
  { step: 'resolved', path: '/impacto', owner: 'Integrador', track: 'industria' },
  { step: 'dispatched', path: '/impacto', owner: 'Integrador', track: 'logistica' },
]

export const ALL_STEPS: Step[] = ['idle', ...FLUJO.map((f) => f.step)]

export const STEP_LABELS: Record<Step, string> = {
  idle: 'Listo',
  incident: 'Falla reportada',
  workshop: 'Taller asignado',
  blocked: 'Insumo faltante',
  backhaul: 'Retorno reservado',
  transit: 'Insumo en ruta',
  crossdock: 'Cross-docking',
  install: 'Técnico en planta',
  resolved: 'Línea reactivada',
  dispatched: 'Lote despachado',
}

export const STEP_TRACK: Record<Step, TrackKey> = {
  idle: 'industria',
  incident: 'industria',
  workshop: 'contratistas',
  blocked: 'contratistas',
  backhaul: 'logistica',
  transit: 'logistica',
  crossdock: 'inmobiliario',
  install: 'rrhh',
  resolved: 'industria',
  dispatched: 'logistica',
}

export const TRACK_LABELS: Record<TrackKey, string> = {
  industria: '01 · Industria',
  logistica: '01 · Logística',
  contratistas: '05 · Contratistas',
  inmobiliario: '03 · Bienes Raíces',
  rrhh: '04 · RRHH',
}

export const STEP_INDEX: Record<Step, number> = ALL_STEPS.reduce(
  (acc, step, index) => ({ ...acc, [step]: index }),
  {} as Record<Step, number>,
)

const STEP_TO_ROUTE = FLUJO.reduce(
  (acc, item) => ({ ...acc, [item.step]: item.path }),
  { idle: '/' } as Record<Step, string>,
)

const ROUTE_TO_STEP = FLUJO.reduce(
  (acc, item) => ({ ...acc, [item.path]: item.step }),
  {} as Record<string, Step>,
)

export function routeToStep(path: string): Step {
  return ROUTE_TO_STEP[path] ?? 'idle'
}

export function stepToRoute(step: Step): string {
  return step === 'idle' ? '/' : STEP_TO_ROUTE[step] ?? '/industria'
}

/** Avanza a la siguiente ruta DISTINTA. workshop→blocked no cambia de URL. */
export function nextDistinctRoute(currentPath: string): string {
  const index = FLUJO.findIndex((item) => item.path === currentPath)
  if (index < 0) return '/industria'
  for (let i = index + 1; i < FLUJO.length; i += 1) {
    if (FLUJO[i].path !== currentPath) return FLUJO[i].path
  }
  return currentPath
}

/**
 * Siguiente paso que ocurre DENTRO de la misma ruta.
 * Si devuelve null, el siguiente paso exige navegación.
 */
export function nextStepWithinRoute(step: Step): Step | null {
  const index = FLUJO.findIndex((item) => item.step === step)
  if (index < 0) return null
  const currentPath = FLUJO[index].path
  const next = FLUJO[index + 1]
  return next && next.path === currentPath ? next.step : null
}

export function isFinalStep(step: Step): boolean {
  return step === 'dispatched'
}
