import { useState } from 'react'
import { HOURLY_COST_DEFAULT, INCIDENT_ID } from '../data/seed'
import { money } from '../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { useCostState, useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'TRACK 01 · INDUSTRIA',
  title: 'Emergencia en planta · Línea 3',
  hint: 'Paso 1 de 9 — reporta la falla y define el costo de parada.',
}

export function IndustriaPage() {
  const setHourlyCost = useDemo((state) => state.setHourlyCost)
  const start = useDemo((state) => state.start)
  const step = useDemo((state) => state.step)
  const { hourlyCost } = useCostState()
  const [draft, setDraft] = useState(String(hourlyCost || HOURLY_COST_DEFAULT))

  const handleCostChange = (raw: string) => {
    setDraft(raw)
    const digits = raw.replace(/\D/g, '')
    if (digits) setHourlyCost(Number(digits))
  }

  const handleStart = () => {
    start()
    setDraft(String(useDemo.getState().hourlyCost))
  }

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="panel-soft p-5">
          <div className="kicker mb-3">Reporte de falla</div>
          <div className="space-y-3 text-[14px]">
            <Row label="Incidente" value={INCIDENT_ID} mono />
            <Row label="Planta" value="Alimentos Valencia C.A." />
            <Row label="Ubicación" value="Zona Industrial, Valencia" />
            <Row label="Activo" value="Reductor línea 3 · eje principal" />
            <Row label="Severidad" value="CRÍTICA" accent />
          </div>
          <div className="mt-5 rounded-lg border border-[rgba(245,158,11,0.4)] bg-[rgba(245,158,11,0.08)] p-3 text-[13px] leading-relaxed text-[var(--warn)]">
            Riesgo de parada de línea. Se requiere fabricación de pieza a medida e insumo especial.
          </div>
        </div>

        <div className="panel-soft p-5">
          <div className="kicker mb-3">Parámetro de la planta</div>
          <label className="muted block text-[12px]" htmlFor="hourly-cost">
            Costo por hora de parada (USD)
          </label>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-2xl font-semibold text-[var(--accent)]">$</span>
            <input
              id="hourly-cost"
              className="num w-full rounded-lg border border-[var(--border)] bg-[#0b1220] px-3 py-2 text-2xl font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]"
              inputMode="numeric"
              value={draft}
              onChange={(event) => handleCostChange(event.target.value)}
            />
            <span className="muted text-sm">/h</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--border)] p-3">
              <div className="muted text-[11px]">PROYECCIÓN 24 H</div>
              <div className="num mt-1 text-xl font-semibold">{money(hourlyCost * 24)}</div>
            </div>
            <div className="rounded-lg border border-[var(--border)] p-3">
              <div className="muted text-[11px]">RANGO ACEPTADO</div>
              <div className="num mt-1 text-xl font-semibold">$ 500 – 10.000</div>
            </div>
          </div>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={handleStart}>
            {step === 'idle' ? 'Provocar falla' : 'Falla activa · continuar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  mono = false,
  accent = false,
}: {
  label: string
  value: string
  mono?: boolean
  accent?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-2">
      <span className="muted text-[12px]">{label}</span>
      <span className={`text-right font-semibold ${mono ? 'num' : ''} ${accent ? 'text-[var(--warn)]' : ''}`}>
        {value}
      </span>
    </div>
  )
}
