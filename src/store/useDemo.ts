import { create } from 'zustand'
import {
  backhauls,
  DEMO_SPEED,
  DOWNTIME_WITH_PLATFORM_H,
  DOWNTIME_WITHOUT_PLATFORM_H,
  facility,
  HOURLY_COST_DEFAULT,
  technician,
  workshops,
} from '../data/seed'
import { freightSaving } from '../lib/scoring'
import { FLUJO, STEP_INDEX, STEP_LABELS, STEP_TRACK, TRACK_LABELS } from '../routes'
import type { ImpactSummary, Step, TimelineEvent, TrackKey } from '../types'

interface DemoState {
  step: Step
  now: number
  hourlyCost: number
  comparison: boolean
  selectedWorkshop?: string
  selectedBackhaul?: string
  accumulatedMs: number
  runningSince: number | null
  events: TimelineEvent[]
  workshops: typeof workshops
  backhauls: typeof backhauls
  facility: typeof facility
  technician: typeof technician

  tick: () => void
  start: () => void
  setHourlyCost: (value: number) => void
  chooseWorkshop: (id: string) => void
  chooseBackhaul: (id: string) => void
  advanceInPlace: (step: Step) => void
  goto: (step: Step) => void
  replay: () => void
  toggleComparison: () => void
}

const baseState = () => ({
  step: 'idle' as Step,
  now: Date.now(),
  hourlyCost: HOURLY_COST_DEFAULT,
  comparison: false,
  selectedWorkshop: undefined as string | undefined,
  selectedBackhaul: undefined as string | undefined,
  accumulatedMs: 0,
  runningSince: null as number | null,
  events: [] as TimelineEvent[],
})

function pushEvent(events: TimelineEvent[], step: Step): TimelineEvent[] {
  if (events.some((event) => event.step === step)) return events
  return [
    ...events,
    {
      step,
      label: STEP_LABELS[step],
      track: STEP_TRACK[step],
      at: Date.now(),
    },
  ]
}

export const useDemo = create<DemoState>()((set) => ({
  ...baseState(),
  workshops,
  backhauls,
  facility,
  technician,

  tick: () => set({ now: Date.now() }),

  start: () =>
    set((state) =>
      state.runningSince
        ? state
        : {
            step: 'incident',
            runningSince: Date.now(),
            events: pushEvent(state.events, 'incident'),
          },
    ),

  setHourlyCost: (value) =>
    set({ hourlyCost: Math.min(10000, Math.max(500, Math.round(value || 0))) }),

  chooseWorkshop: (id) =>
    set((state) => {
      if (!state.workshops.some((workshop) => workshop.id === id)) return state
      return {
        selectedWorkshop: id,
        step: 'blocked',
        events: pushEvent(state.events, 'blocked'),
      }
    }),

  chooseBackhaul: (id) =>
    set((state) => {
      if (!state.backhauls.some((backhaul) => backhaul.id === id)) return state
      return {
        selectedBackhaul: id,
        step: 'transit',
        events: pushEvent(state.events, 'transit'),
      }
    }),

  // Transiciones que ocurren sin cambiar de URL: workshop→blocked,
  // backhaul→transit y resolved→dispatched.
  advanceInPlace: (step) =>
    set((state) =>
      state.step === step ? state : { step, events: pushEvent(state.events, step) },
    ),

  goto: (step) =>
    set((state) => {
      if (state.step === step) return state
      const patch: Partial<DemoState> = { step, events: pushEvent(state.events, step) }
      if (step === 'resolved' && state.runningSince !== null) {
        patch.accumulatedMs = state.accumulatedMs + Math.max(0, Date.now() - state.runningSince)
        patch.runningSince = null
      }
      return patch
    }),

  replay: () => set(baseState()),

  toggleComparison: () => set((state) => ({ comparison: !state.comparison })),
}))

/** Costo actual de la parada. Calculado por timestamp para no acumular deriva. */
export function useCostState() {
  const hourlyCost = useDemo((state) => state.hourlyCost)
  const accumulatedMs = useDemo((state) => state.accumulatedMs)
  const runningSince = useDemo((state) => state.runningSince)
  const now = useDemo((state) => state.now)

  const elapsedMs = accumulatedMs + (runningSince !== null ? Math.max(0, now - runningSince) : 0)
  const currentCost = (hourlyCost / 3_600_000) * elapsedMs * DEMO_SPEED

  return { elapsedMs, currentCost, paused: runningSince === null, hourlyCost }
}

export function useImpact(): ImpactSummary {
  const step = useDemo((state) => state.step)
  const hourlyCost = useDemo((state) => state.hourlyCost)
  const selectedBackhaulId = useDemo((state) => state.selectedBackhaul)
  const allBackhauls = useDemo((state) => state.backhauls)

  const selected = allBackhauls.find((item) => item.id === selectedBackhaulId)
  const activeTracks: TrackKey[] = []
  const reached = STEP_INDEX[step] - 1
  FLUJO.filter((_, index) => index <= reached).forEach((item) => {
    if (!activeTracks.includes(item.track)) activeTracks.push(item.track)
  })

  return {
    avoidedCost: hourlyCost * (DOWNTIME_WITHOUT_PLATFORM_H - DOWNTIME_WITH_PLATFORM_H),
    hoursAvoided: DOWNTIME_WITHOUT_PLATFORM_H - DOWNTIME_WITH_PLATFORM_H,
    freightSaved: selected ? freightSaving(selected) : 0,
    activeTracks,
  }
}

export function useCurrentStage() {
  const step = useDemo((state) => state.step)
  const item = FLUJO.find((flow) => flow.step === step) ?? FLUJO[0]
  return {
    label: STEP_LABELS[step],
    track: TRACK_LABELS[STEP_TRACK[step]],
    owner: item.owner,
  }
}
