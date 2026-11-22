import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { HOURLY_COST_DEFAULT } from '../data/seed'
import { money } from '../lib/format'
import { DOWNTIME_WITHOUT_PLATFORM_H } from '../data/seed'
import { CorridorMap } from '../components/CorridorMap'
import { useCostState, useDemo } from '../store/useDemo'
import { DemoControls } from './DemoControls'
import { ImpactPanel } from './ImpactPanel'
import { RouteSync } from './RouteSync'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'
import { TrackBadges } from './TrackBadges'

export function AppShell() {
  const tick = useDemo((state) => state.tick)
  const comparison = useDemo((state) => state.comparison)
  const { hourlyCost } = useCostState()

  // Un único intervalo para todo el tablero. Ninguna página genera timers del costo.
  useEffect(() => {
    const id = window.setInterval(tick, 100)
    return () => window.clearInterval(id)
  }, [tick])

  return (
    <div className="flex min-h-screen flex-col gap-3 p-3 lg:p-4">
      <RouteSync />
      <TopBar />

      {comparison && (
        <div className="panel flex items-center justify-between border-[rgba(245,158,11,0.5)] bg-[rgba(245,158,11,0.08)] px-4 py-2 text-[12px]">
          <span className="font-bold text-[var(--warn)]">MODO SIN PLATAFORMA</span>
          <span className="muted">
            {DOWNTIME_WITHOUT_PLATFORM_H} h de parada · {money(hourlyCost || HOURLY_COST_DEFAULT)}/h ·
            búsqueda de acero, taller y técnico por separado
          </span>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-[260px_minmax(0,1fr)_330px]">
        <aside className="space-y-3">
          <Timeline />
          <div className="panel p-4">
            <div className="kicker mb-2">Regla del demo</div>
            <p className="muted text-[12px] leading-relaxed">
              Un solo incidente, cinco actores. La URL cambia; el contador y el inventario no.
            </p>
          </div>
        </aside>

        <main className="panel min-h-[520px] overflow-y-auto p-5 lg:p-6 rise-in">
          <Outlet />
        </main>

        <aside className="space-y-3">
          <ImpactPanel />
          <CorridorMap />
          <TrackBadges />
        </aside>
      </div>

      <DemoControls />
    </div>
  )
}
