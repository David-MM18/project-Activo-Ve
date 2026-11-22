import { hours } from '../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'TRACK 04 · RRHH / CAPACITACIÓN',
  title: 'Técnico certificado en planta',
  hint: 'Paso 5 de 9 — intervención y puesta en marcha de la línea.',
}

const CHECKLIST = [
  'Traslado del insumo al sitio de trabajo',
  'Montaje del eje y calibración del reductor',
  'Puesta en marcha y validación de la línea 3',
]

export function RRHHPage() {
  const technician = useDemo((state) => state.technician)

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      <div className="panel-soft p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="kicker">Especialista asignado</div>
            <div className="mt-2 text-2xl font-semibold">{technician.name}</div>
            <div className="muted mt-1 text-[13px]">{technician.specialty}</div>
          </div>
          <div className="text-right">
            <div className="chip text-[var(--accent)]">{technician.certification}</div>
            <div className="muted mt-2 text-[12px]">Disponible en {hours(technician.etaHours)}</div>
          </div>
        </div>

        <div className="mt-7">
          <div className="kicker mb-3">Intervención</div>
          <div className="space-y-2">
            {CHECKLIST.map((item, index) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3 rise-in"
                style={{ animationDelay: `${index * 220}ms` }}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[rgba(52,211,153,0.15)] text-[11px] font-bold text-[var(--ok)]">
                  ✓
                </span>
                <span className="text-[13px]">{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-[rgba(52,211,153,0.4)] bg-[rgba(52,211,153,0.08)] p-4 text-[13px] text-[var(--ok)]">
          Línea 3 reactivada. El contador de costo de parada se detiene en este punto.
        </div>
      </div>
    </div>
  )
}
