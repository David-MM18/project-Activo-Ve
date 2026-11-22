import { useNavigate } from 'react-router-dom'
import { INCIDENT_ID } from '../data/seed'
import { PageHeader } from '../shell/PageHeader'
import { useDemo } from '../store/useDemo'
import type { PageMeta } from '../types'

export const PAGE_META: PageMeta = {
  track: 'ACTIVOVE · CORREDOR CENTRAL',
  title: 'Sala de guerra operativa',
  hint: 'Un incidente, cinco actores, un solo hilo de ejecución.',
}

export function IdlePage() {
  const navigate = useNavigate()
  const start = useDemo((state) => state.start)

  const handleStart = () => {
    start()
    navigate('/industria')
  }

  return (
    <div className="rise-in">
      <PageHeader meta={PAGE_META} />

      <div className="rounded-2xl border border-[var(--border)] bg-[#0b1220] p-8 text-center">
        <div className="kicker">Incidente de muestra</div>
        <div className="num mt-2 text-3xl font-semibold">{INCIDENT_ID}</div>
        <p className="muted mx-auto mt-4 max-w-lg text-[14px] leading-relaxed">
          Una planta de alimentos en Valencia está a punto de parar su línea 3. El reductor falló
          y la pieza de reemplazo requiere un bloque de acero que está en Caracas.
        </p>
        <button type="button" className="btn btn-primary mt-7 px-8 py-3 text-[15px]" onClick={handleStart}>
          Provocar falla →
        </button>
        <div className="muted mt-4 text-[11px]">O presiona Space para avanzar</div>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {[
          ['01', 'Industria', 'Orden crítica de planta'],
          ['05', 'Contratistas', 'Taller metalmecánico en 18 h'],
          ['01', 'Logística', 'Retorno vacío a mitad de tarifa'],
        ].map(([code, title, detail]) => (
          <div key={title} className="panel-soft p-4">
            <div className="kicker">TRACK {code}</div>
            <div className="mt-2 text-sm font-semibold">{title}</div>
            <div className="muted mt-1 text-[12px]">{detail}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
