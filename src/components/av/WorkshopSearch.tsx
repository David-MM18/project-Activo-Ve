import { Card } from "@/components/av/ui";
import { cn } from "@/lib/utils";

export const urgencyOptions = ["Express", "Por tiempo", "Por disponibilidad"] as const;
export type Urgency = (typeof urgencyOptions)[number];

export function MultiPills({ value, onChange }: { value: Urgency[]; onChange: (v: Urgency[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {urgencyOptions.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn("rounded-full border px-4 py-1.5 text-sm transition", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {on ? "✓ " : ""}{o}
          </button>
        );
      })}
    </div>
  );
}

const workshops = [
  { name: "Rodamientos & Ejes Valencia", zone: "Zona Industrial Sur", km: 4.2, hours: 2, hasStock: true, specialties: ["Rodamientos", "Ejes", "Motores"], rating: 4.8 },
  { name: "Tornería Hermanos Pérez", zone: "San Diego", km: 6.1, hours: 18, hasStock: false, specialties: ["Tornería CNC", "Ejes a medida"], rating: 4.9 },
  { name: "Suministros Industriales Flor Amarilla", zone: "Flor Amarilla", km: 9.8, hours: 4, hasStock: true, specialties: ["Motores", "Rodamientos"], rating: 4.5 },
  { name: "Metalmecánica San Diego", zone: "San Diego", km: 12.4, hours: 26, hasStock: false, specialties: ["Fresado", "Soldadura", "Bronce"], rating: 4.6 },
  { name: "Hidráulica Los Guayos", zone: "Los Guayos", km: 15.0, hours: 6, hasStock: true, specialties: ["Bombas", "Sellos", "Mangueras"], rating: 4.3 },
  { name: "Fundiciones Tocuyito", zone: "Tocuyito", km: 21.5, hours: 40, hasStock: false, specialties: ["Fundición", "Bronce", "Piezas descontinuadas"], rating: 4.7 },
];

export function WorkshopList({ q, urg }: { q: string; urg: Urgency[] }) {
  const list = workshops
    .filter((w) => !q || (w.name + w.zone + w.specialties.join(" ")).toLowerCase().includes(q.toLowerCase()))
    .filter((w) => !urg.includes("Por disponibilidad") || w.hasStock)
    .filter((w) => !urg.includes("Express") || w.hours <= 8)
    .sort((a, b) => (urg.includes("Por tiempo") ? a.hours - b.hours : a.km - b.km));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{list.length} talleres encontrados</p>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {list.map((w) => (
          <Card key={w.name}>
            <div className="flex justify-between"><span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", w.hasStock ? "bg-primary text-primary-foreground" : "bg-mint text-primary-foreground")}>{w.hasStock ? "Tiene la pieza" : "Puede fabricarla"}</span><span className="text-xs text-muted-foreground">★ {w.rating}</span></div>
            <p className="mt-3 font-display text-lg font-bold">{w.name}</p>
            <p className="text-xs text-muted-foreground">{w.zone} · {w.km} km</p>
            <div className="mt-2 flex flex-wrap gap-1">{w.specialties.map((s) => <span key={s} className="rounded-full bg-muted px-2 py-0.5 text-xs">{s}</span>)}</div>
            <div className="mt-4 flex items-center justify-between"><span className="text-sm font-semibold">Listo en {w.hours} h</span><button className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background">Abrir chat</button></div>
          </Card>
        ))}
      </div>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Ningún taller cumple todas las urgencias elegidas. Prueba quitar alguna.</p>}
    </div>
  );
}
