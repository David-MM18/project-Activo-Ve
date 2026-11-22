import { hours, money } from '../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { useImpact } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'CIERRE DE CICLO · TODOS LOS TRACKS',
  title: 'Resultado del corredor',
  hint: 'Pasos 6–7 de 9 — línea activa y lote terminado en retorno inverso.',
}

export function ImpactPage() {
  const { avoidedCost, hoursAvoided, freightSaved } = useImpact()

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      <div className="rounded-2xl border border-[rgba(52,211,153,0.45)] bg-[rgba(52,211,153,0.07)] p-7 text-center">
        <div className="kicker text-[var(--ok)]">PARADA EVITADA</div>
        <div className="num mt-3 text-5xl font-semibold text-[var(--ok)]">{money(avoidedCost)}</div>
        <div className="muted mt-2 text-[13px]">
          {hours(hoursAvoided)} frente al escenario sin plataforma
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <Card label="TIEMPO EVITADO" value={hours(hoursAvoided)} />
        <Card label="FLETE AHORRADO" value={money(freightSaved)} />
        <Card label="TRACKS ACTIVADOS" value="5 de 5" accent />
      </div>

      <div className="panel-soft mt-6 p-5">
        <div className="kicker">Despacho inverso</div>
        <div className="mt-3 grid gap-3 md:grid-cols-3 text-[13px]">
          <div>
            <div className="muted text-[11px]">ORIGEN</div>
            <div className="mt-1 font-semibold">Planta · Valencia</div>
          </div>
          <div>
            <div className="muted text-[11px]">CARGA</div>
            <div className="mt-1 font-semibold">Lote terminado consolidado</div>
          </div>
          <div>
            <div className="muted text-[11px]">DESTINO</div>
            <div className="mt-1 font-semibold">Caracas / Puerto Cabello</div>
          </div>
        </div>
        <div className="muted mt-4 border-t border-[var(--border)] pt-4 text-[12px] leading-relaxed">
          El mismo espacio de retorno que trajo el insumo se usa para despachar la producción.
          Modelo de ingresos: 10 % sobre el flete + suscripción de continuidad por planta.
        </div>
      </div>
    </div>
  )
}

function Card({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="panel-soft p-4">
      <div className="muted text-[11px]">{label}</div>
      <div className={`num mt-1 text-2xl font-semibold ${accent ? 'text-[var(--accent)]' : ''}`}>{value}</div>
    </div>
  )
}
