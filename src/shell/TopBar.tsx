import { HOURLY_COST_DEFAULT, INCIDENT_ID } from '../data/seed'
import { money } from '../lib/format'
import { STEP_LABELS } from '../routes'
import { useCostState, useCurrentStage, useDemo } from '../store/useDemo'

export function TopBar() {
  const { currentCost, paused, hourlyCost } = useCostState()
  const stage = useCurrentStage()
  const step = useDemo((state) => state.step)

  return (
    <header className="panel flex items-center justify-between gap-4 px-5 py-3">
      <div className="flex items-center gap-4">
        <div>
          <div className="kicker">ActivoVE · Corredor Central</div>
          <div className="mt-0.5 text-lg font-semibold num">{INCIDENT_ID}</div>
        </div>
        <div className="h-9 w-px bg-[var(--border)]" />
        <div>
          <div className="muted text-[11px]">ETAPA ACTUAL</div>
          <div className="mt-0.5 text-sm font-semibold">{stage.label}</div>
        </div>
        <span className="chip muted">{stage.track}</span>
      </div>

      <div className="flex items-center gap-6">
        <div className="text-right">
          <div className="muted text-[11px]">COSTO DE PARADA</div>
          <div className="text-sm font-semibold num">
            {money(hourlyCost || HOURLY_COST_DEFAULT)}/h
          </div>
        </div>
        <div className="h-9 w-px bg-[var(--border)]" />
        <div className="text-right">
          <div className="muted flex items-center justify-end gap-2 text-[11px]">
            {paused ? 'CONTADOR DETENIDO' : 'CONTANDO'}
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                paused ? 'bg-[var(--muted)]' : 'bg-[var(--warn)] pulse-dot'
              }`}
            />
          </div>
          <div
            className={`num text-2xl font-semibold ${
              step === 'resolved' || step === 'dispatched' ? 'text-[var(--ok)]' : 'text-[var(--warn)]'
            }`}
          >
            {money(currentCost)}
          </div>
        </div>
      </div>
      <span className="sr-only">{STEP_LABELS[step]}</span>
    </header>
  )
}
