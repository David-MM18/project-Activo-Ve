import { ALL_STEPS, STEP_INDEX, STEP_LABELS } from '../routes'
import { useDemo } from '../store/useDemo'

export function Timeline() {
  const step = useDemo((state) => state.step)
  const currentIndex = STEP_INDEX[step]

  return (
    <section className="panel p-4">
      <div className="kicker mb-3">Flujo del incidente</div>
      <div className="flex flex-col gap-1.5">
        {ALL_STEPS.map((item, index) => {
          const done = index < currentIndex
          const active = index === currentIndex
          return (
            <div
              key={item}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] ${
                active ? 'bg-[rgba(34,211,238,0.1)] text-[var(--accent)]' : done ? 'text-[var(--text)]' : 'muted'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[#04121b]'
                    : done
                      ? 'border-[var(--ok)] text-[var(--ok)]'
                      : 'border-[var(--border)]'
                } ${active && !done ? 'pulse-dot' : ''}`}
              >
                {done ? '✓' : index + 1}
              </span>
              <span className="truncate font-medium">{STEP_LABELS[item]}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
