import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Priority } from "@/lib/data";
import { priorityLabel } from "@/lib/data";
import { Button } from "@/components/ui/button";

const nav = [
  { to: "/planta", label: "Planta" },
  { to: "/vendedor", label: "Taller" },
  { to: "/conductor", label: "Conductor" },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          activo<span className="text-primary">-ve</span>
        </Link>
        <nav className="flex flex-wrap gap-1 rounded-full bg-card p-1">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} className="rounded-full px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground"
              activeProps={{ className: "!bg-primary !text-primary-foreground font-semibold" }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <Button asChild variant="outline" className="rounded-full"><Link to="/acceso">Acceder</Link></Button>
      </header>
      <main className="av-enter mx-auto max-w-7xl px-6 pb-16">{children}</main>
    </div>
  );
}

export function PageTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mb-6 mt-2">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{kicker}</p>
      <h1 className="font-display text-3xl font-bold md:text-4xl">{title}</h1>
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("av-card rounded-3xl bg-card p-5", className)}>{children}</div>;
}

export function Kpi({ label, value, hint, bar, tone = "primary" }: { label: string; value: string; hint: string; bar: number; tone?: "primary" | "mint" | "amber" }) {
  return (
    <Card>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-4xl font-bold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      <Bar value={bar} tone={tone} className="mt-4" />
    </Card>
  );
}

export function Bar({ value, tone = "primary", className }: { value: number; tone?: "primary" | "mint" | "amber"; className?: string }) {
  const c = tone === "mint" ? "bg-mint" : tone === "amber" ? "bg-amber" : "bg-primary";
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("av-bar h-full rounded-full", c)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

export function Avatars({ people }: { people: string[] }) {
  return (
    <div className="flex -space-x-2">
      {people.map((p) => (
        <span key={p} className="grid h-8 w-8 place-items-center rounded-full border-2 border-background bg-secondary text-[10px] font-semibold">{p}</span>
      ))}
    </div>
  );
}

export function PriorityBadge({ p }: { p: Priority }) {
  const c = p === "critica" ? "bg-primary text-primary-foreground" : p === "alta" ? "bg-amber text-primary-foreground" : "bg-muted text-muted-foreground";
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", c)}>{priorityLabel[p]}</span>;
}

export function Pills<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {options.map((o) => (
        <Button key={o} variant="ghost" aria-pressed={o === value} onClick={() => onChange(o)} className={cn("rounded-full border px-4 py-1.5 text-sm transition",
          o === value ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")}>
          {o}
        </Button>
      ))}
    </div>
  );
}

export function ActionZone({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 rounded-[2rem] bg-inverse p-6 text-inverse-foreground md:p-8">
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-primary ring-4 ring-primary/30" />
        <h2 className="font-display text-xl font-bold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function SlaBar({ elapsed, total }: { elapsed: number; total: number }) {
  const pct = (elapsed / total) * 100;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
        <span>{elapsed} h de {total} h</span><span>{Math.max(0, total - elapsed)} h restantes</span>
      </div>
      <Bar value={pct} tone={pct > 75 ? "amber" : "mint"} />
    </div>
  );
}
