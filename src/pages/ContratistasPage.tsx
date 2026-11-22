import { hours } from '../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'TRACK 05 · CONTRATISTAS',
  title: 'Red metalmecánica de Valencia',
  hint: 'Paso 2 de 9 — selecciona el taller con mejor puntaje.',
}

export function ContratistasPage() {
  const workshops = useDemo((state) => state.workshops)
  const selectedId = useDemo((state) => state.selectedWorkshop)
  const step = useDemo((state) => state.step)
  const chooseWorkshop = useDemo((state) => state.chooseWorkshop)

  const ranked = [...workshops].sort((a, b) => b.score - a.score)
  const selected = workshops.find((item) => item.id === selectedId)
  const blocked = step === 'blocked'

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      {blocked && selected ? (
        <div className="panel-soft p-6">
          <div className="kicker text-[var(--warn)]">Taller asignado · {selected.name}</div>
          <blockquote className="mt-4 text-2xl font-semibold leading-snug">
            “Tengo la capacidad. No tengo el acero.”
          </blockquote>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <Fact label="Fabricación" value={hours(selected.etaHours)} />
            <Fact label="Distancia a planta" value={`${selected.distanceKm} km`} />
            <Fact label="Insumo requerido" value={selected.missingInput ?? 'Acero especial'} wide />
          </div>
          <div className="mt-6 rounded-lg border border-[rgba(245,158,11,0.4)] bg-[rgba(245,158,11,0.08)] p-4 text-[13px] leading-relaxed text-[var(--warn)]">
            El cuello de botella ya no es el taller: es el insumo en Caracas. Siguiente paso → Logística.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {ranked.map((workshop, index) => (
            <div
              key={workshop.id}
              className={`panel-soft flex flex-wrap items-center justify-between gap-4 p-4 ${
                index === 0 ? 'border-[rgba(34,211,238,0.6)]' : ''
              }`}
            >
              <div className="min-w-[220px] flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{workshop.name}</span>
                  {index === 0 && <span className="chip text-[var(--accent)]">MEJOR MATCH</span>}
                </div>
                <div className="muted mt-1 text-[12px]">{workshop.specialty}</div>
              </div>
              <div className="flex items-center gap-6">
                <Metric label="ETA" value={hours(workshop.etaHours)} />
                <Metric label="DIST." value={`${workshop.distanceKm} km`} />
                <Metric label="SCORE" value={workshop.score.toFixed(2)} accent />
                <button type="button" className="btn btn-primary" onClick={() => chooseWorkshop(workshop.id)}>
                  Asignar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Metric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="text-center">
      <div className="muted text-[10px] tracking-wider">{label}</div>
      <div className={`num mt-0.5 text-sm font-semibold ${accent ? 'text-[var(--accent)]' : ''}`}>{value}</div>
    </div>
  )
}

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`rounded-lg border border-[var(--border)] p-3 ${wide ? 'md:col-span-3' : ''}`}>
      <div className="muted text-[11px]">{label}</div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
    </div>
  )
}
