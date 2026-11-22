import { hours, money, pct } from '../lib/format'
import { discountedFare, freightSaving } from '../lib/scoring'
import { PageHeader } from '../shell/PageHeader'
import { useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'TRACK 01 · LOGÍSTICA',
  title: 'Espacio de retorno disponible',
  hint: 'Paso 3 de 9 — reserva el camión que vuelve vacío por la ARC.',
}

export function LogisticsPage() {
  const backhauls = useDemo((state) => state.backhauls)
  const selectedId = useDemo((state) => state.selectedBackhaul)
  const step = useDemo((state) => state.step)
  const chooseBackhaul = useDemo((state) => state.chooseBackhaul)

  const ranked = [...backhauls].sort((a, b) => b.score - a.score)
  const selected = backhauls.find((item) => item.id === selectedId)
  const inTransit = step === 'transit'

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      {inTransit && selected ? (
        <div className="panel-soft p-6">
          <div className="kicker text-[var(--ok)]">Retorno reservado · {selected.carrier}</div>
          <h2 className="mt-3 text-2xl font-semibold">Insumo en ruta hacia Valencia</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <Fact label="Ruta" value={selected.route} />
            <Fact label="Llegada" value={hours(selected.etaHours)} />
            <Fact label="Espacio libre" value={pct(selected.freePct)} />
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-[var(--border)] p-4">
              <div className="muted text-[11px]">TARIFA DE REFERENCIA</div>
              <div className="num mt-1 text-xl text-[var(--muted)] line-through">
                {money(selected.referenceFare)}
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(52,211,153,0.5)] bg-[rgba(52,211,153,0.08)] p-4">
              <div className="muted text-[11px]">TARIFA DE RETORNO · 50%</div>
              <div className="num mt-1 text-2xl font-semibold text-[var(--ok)]">
                {money(discountedFare(selected))}
              </div>
            </div>
          </div>
          <div className="mt-5 text-[13px] text-[var(--ok)]">
            Ahorro de flete: {money(freightSaving(selected))} · el acero llega al taller antes de la fabricación.
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {ranked.map((backhaul, index) => (
            <div
              key={backhaul.id}
              className={`panel-soft flex flex-wrap items-center justify-between gap-4 p-4 ${
                index === 0 ? 'border-[rgba(34,211,238,0.6)]' : ''
              }`}
            >
              <div className="min-w-[220px] flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{backhaul.carrier}</span>
                  {index === 0 && <span className="chip text-[var(--accent)]">MEJOR MATCH</span>}
                </div>
                <div className="muted mt-1 text-[12px]">
                  {backhaul.route} · rating {backhaul.rating.toFixed(1)}
                </div>
              </div>
              <div className="flex items-center gap-5">
                <Metric label="LIBRE" value={pct(backhaul.freePct)} />
                <Metric label="ETA" value={hours(backhaul.etaHours)} />
                <Metric label="TARIFA ×0.5" value={money(discountedFare(backhaul))} accent />
                <Metric label="SCORE" value={backhaul.score.toFixed(2)} />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => chooseBackhaul(backhaul.id)}
                >
                  Reservar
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] p-3">
      <div className="muted text-[11px]">{label}</div>
      <div className="num mt-1 text-sm font-semibold">{value}</div>
    </div>
  )
}
