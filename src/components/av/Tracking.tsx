import { useState } from "react";
import { Card, SlaBar, Pills } from "@/components/av/ui";
import { CorridorLeafletMap } from "@/components/av/CorridorLeafletMap";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";

type Status = "En preparación" | "En camino" | "Entregado";
type Tracked = { id: string; title: string; buyer: string; seller: string; usd: number; status: Status; invoice: string; date: string; progress: number; elapsed: number; total: number };

const tracked: Tracked[] = [
  { id: "OC-2041", title: "Eje reductor línea 3", buyer: "Alimentos del Centro", seller: "Tornería Hermanos Pérez", usd: 420, status: "En preparación", invoice: "F-0098", date: "Hoy", progress: 0.2, elapsed: 7, total: 18 },
  { id: "OC-2039", title: "Motor 15HP trifásico", buyer: "Envases Carabobo", seller: "Rodamientos & Ejes Valencia", usd: 860, status: "En camino", invoice: "F-0097", date: "Hoy", progress: 0.6, elapsed: 5, total: 8 },
  { id: "OC-2030", title: "Bocina de bronce prensa", buyer: "Metalúrgica Tocuyito", seller: "Tornería Hermanos Pérez", usd: 275, status: "Entregado", invoice: "F-0091", date: "20/11/2026", progress: 1, elapsed: 30, total: 36 },
  { id: "OC-2022", title: "Piñón Z-32 a medida", buyer: "Alimentos del Centro", seller: "Metalmecánica San Diego", usd: 190, status: "Entregado", invoice: "F-0084", date: "17/11/2026", progress: 1, elapsed: 22, total: 24 },
];

const flow: Status[] = ["En preparación", "En camino", "Entregado"];
const filters = ["Todas", ...flow] as const;

export function Tracking({ role }: { role: "comprador" | "vendedor" }) {
  const [f, setF] = useState<(typeof filters)[number]>("Todas");
  const list = tracked.filter((t) => f === "Todas" || t.status === f);
  const [sel, setSel] = useState(tracked[0]!.id);
  const o = list.find((t) => t.id === sel) ?? list[0];
  const [ratings, setRatings] = useState<Record<string, number>>({});

  return (
    <div>
      <Pills options={filters} value={f} onChange={setF} />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          {list.map((t) => (
            <button key={t.id} onClick={() => setSel(t.id)} className={cn("w-full rounded-3xl bg-card p-4 text-left", o?.id === t.id && "ring-2 ring-primary")}>
              <div className="flex justify-between text-xs text-muted-foreground"><span>{t.id} · {t.date}</span><StatusTag s={t.status} /></div>
              <p className="mt-2 font-semibold">{t.title}</p>
              <p className="text-xs text-muted-foreground">{role === "comprador" ? t.seller : t.buyer}</p>
            </button>
          ))}
          {list.length === 0 && <p className="text-sm text-muted-foreground">No hay pedidos en este estado.</p>}
        </div>
        {o && (
          <div className="space-y-4">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-xs text-muted-foreground">{o.id} · {role === "comprador" ? `Vendedor: ${o.seller}` : `Comprador: ${o.buyer}`}</p>
                  <h2 className="font-display text-2xl font-bold">{o.title}</h2></div>
                <StatusTag s={o.status} />
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2">
                {flow.map((s, i) => {
                  const done = flow.indexOf(o.status) >= i;
                  return <div key={s}><div className={cn("h-2 rounded-full", done ? "bg-primary" : "bg-muted")} /><p className={cn("mt-2 text-xs", done ? "font-semibold" : "text-muted-foreground")}>{s}</p></div>;
                })}
              </div>
              <div className="mt-5"><SlaBar elapsed={o.elapsed} total={o.total} /></div>
            </Card>
            {o.status === "Entregado" ? (
              <Card>
                <p className="text-sm font-semibold text-primary">Pieza entregada · {o.date}</p>
                <p className="mt-1 text-sm text-muted-foreground">Recibida en planta y confirmada con foto del conductor.</p>
                <div className="mt-4 space-y-1 rounded-2xl bg-muted p-4 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Factura</span><span>{o.invoice}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span className="font-semibold">{formatMoney(o.usd, "USD")} · {formatMoney(o.usd, "Bs")}</span></div>
                  <button className="mt-2 text-xs font-semibold text-primary">Descargar factura</button>
                </div>
                {role === "comprador" && (
                  <div className="mt-4">
                    <p className="text-sm font-semibold">Califica a {o.seller}</p>
                    <div className="mt-2 flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} aria-label={`${n} estrellas`} onClick={() => setRatings({ ...ratings, [o.id]: n })}
                          className={cn("text-2xl", (ratings[o.id] ?? 0) >= n ? "text-primary" : "text-muted-foreground")}>★</button>
                      ))}
                    </div>
                    {ratings[o.id] ? <p className="mt-1 text-xs text-mint">¡Gracias! Calificaste con {ratings[o.id]} de 5.</p> : <p className="mt-1 text-xs text-muted-foreground">Tu calificación ayuda a otras plantas a elegir taller.</p>}
                  </div>
                )}
              </Card>
            ) : (
              <Card>
                <p className="mb-2 text-sm text-muted-foreground">
                  {role === "comprador" ? "Ruta del envío hacia tu planta" : "Ruta del envío hacia el comprador"}
                </p>
                <CorridorLeafletMap className="h-[340px]" />
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusTag({ s }: { s: Status }) {
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", s === "Entregado" ? "bg-primary text-primary-foreground" : s === "En camino" ? "bg-amber text-primary-foreground" : "bg-muted text-muted-foreground")}>{s}</span>;
}
