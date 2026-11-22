import { hours, money } from '../lib/format'
import { useImpact } from '../store/useDemo'

export function ImpactPanel() {
  const { avoidedCost, hoursAvoided, freightSaved } = useImpact()

  return (
    <section className="panel p-4">
      <div className="kicker mb-3">Impacto del corredor</div>
      <div className="space-y-3">
        <div>
          <div className="muted text-[11px]">PARADA EVITADA</div>
          <div className="num text-2xl font-semibold text-[var(--ok)]">{money(avoidedCost)}</div>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-3">
          <div>
            <div className="muted text-[11px]">HORAS</div>
            <div className="num text-lg font-semibold">{hours(hoursAvoided)}</div>
          </div>
          <div>
            <div className="muted text-[11px]">FLETE AHORRADO</div>
            <div className="num text-lg font-semibold">{money(freightSaved)}</div>
          </div>
        </div>
      </div>
    </section>
  )
}
