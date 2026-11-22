import type { PageMeta } from '../types'

export function PageHeader({ meta }: { meta: PageMeta }) {
  return (
    <div className="mb-5">
      <div className="kicker">{meta.track}</div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">{meta.title}</h1>
      <div className="muted mt-1 text-[13px]">{meta.hint}</div>
      <div className="mt-4 h-px w-full bg-[var(--border)]" />
    </div>
  )
}
