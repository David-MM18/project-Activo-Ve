import { TRACK_LABELS } from '../routes'
import { useImpact } from '../store/useDemo'
import type { TrackKey } from '../types'

const ORDER: TrackKey[] = ['industria', 'contratistas', 'logistica', 'inmobiliario', 'rrhh']

export function TrackBadges() {
  const { activeTracks } = useImpact()

  return (
    <section className="panel p-4">
      <div className="kicker mb-3">Tracks Valenvalley</div>
      <div className="flex flex-wrap gap-2">
        {ORDER.map((track) => {
          const active = activeTracks.includes(track)
          return (
            <span
              key={track}
              className={`chip ${active ? 'text-[var(--accent)]' : 'muted opacity-45'}`}
              style={
                active
                  ? { borderColor: 'rgba(34,211,238,0.5)', background: 'rgba(34,211,238,0.08)' }
                  : undefined
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-[var(--accent)]' : 'bg-[var(--muted)]'}`}
              />
              {TRACK_LABELS[track]}
            </span>
          )
        })}
      </div>
    </section>
  )
}
