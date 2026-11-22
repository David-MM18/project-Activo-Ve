import { hours } from '../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'TRACK 03 · BIENES RAÍCES',
  title: 'Pulmón y cross-docking',
  hint: 'Paso 4 de 9 — recepción, resguardo y consolidación de la carga.',
}

export function CrossDockPage() {
  const facility = useDemo((state) => state.facility)

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      <div className="panel-soft p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xl font-semibold">{facility.name}</div>
            <div className="muted mt-1 text-[13px]">{facility.location}</div>
          </div>
          <span className="chip text-[var(--accent)]">RESGUARDO {hours(facility.holdHours)}</span>
        </div>

        <div className="mt-6 space-y-4">
          <Bar label="Recibido" value={facility.received} />
          <Bar label="Resguardado" value={facility.stored} />
          <Bar label="Consolidado para taller" value={facility.consolidated} accent />
        </div>

        <div className="mt-7 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] p-4">
            <div className="kicker">Entrada</div>
            <div className="mt-2 text-[14px]">Bloque AISI 4140 desde Caracas</div>
            <div className="muted mt-1 text-[12px]">Camión de retorno · tarifa reducida</div>
          </div>
          <div className="rounded-lg border border-[var(--border)] p-4">
            <div className="kicker">Salida</div>
            <div className="mt-2 text-[14px]">Insumo + pieza fabricada al taller</div>
            <div className="muted mt-1 text-[12px]">{facility.pallets} tarimas consolidadas</div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Bar({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[12px]">
        <span className="muted">{label}</span>
        <span className={`num font-semibold ${accent ? 'text-[var(--accent)]' : ''}`}>{value} %</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b1220]">
        <div
          className={`h-full rounded-full ${accent ? 'bg-[var(--accent)]' : 'bg-[#375276]'}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  )
}
