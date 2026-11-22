import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell, PageTitle, Kpi, Card, Pills, PriorityBadge, SlaBar, Bar, ActionZone } from "@/components/av/ui";
import { orders, inventory } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Tracking } from "@/components/av/Tracking";

export const Route = createFileRoute("/vendedor")({
  head: () => ({ meta: [
    { title: "Taller · activo-ve" }, { name: "description", content: "Órdenes que piden pieza, ofertas, inventario y seguimiento del taller." },
    { property: "og:title", content: "Taller · activo-ve" }, { property: "og:description", content: "Órdenes que piden pieza, ofertas, inventario y seguimiento del taller." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Vendedor,
});
const tabs = ["Órdenes disponibles", "Mis ofertas", "Seguimiento", "Inventario"] as const;
const offers = [
  { id: "OC-2041", t: "Eje reductor línea 3", price: "$420 (Bs a tasa del día)", time: "18 h", st: "Aceptada" },
  { id: "OC-2035", t: "Rodamientos SKF 6310", price: "$310", time: "24 h", st: "En negociación" },
  { id: "OC-2027", t: "Piñón Z-32", price: "$190", time: "30 h", st: "Rechazada" },
];

function Vendedor() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Órdenes disponibles");
  const [sel, setSel] = useState(orders[0]!.id);
  const o = orders.find((x) => x.id === sel)!;
  return (
    <Shell>
      <PageTitle kicker="Tornería Hermanos Pérez · San Diego" title="Panel del taller" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi label="Órdenes que te piden" value="6" hint="2 críticas cerca de ti" bar={60} />
        <Kpi label="Ofertas aceptadas" value="68%" hint="Últimos 30 días" bar={68} tone="mint" />
        <Kpi label="Órdenes en curso" value="2" hint="1 cerca del tiempo límite" bar={70} tone="amber" />
      </div>
      <Pills options={tabs} value={tab} onChange={setTab} />
      {tab === "Órdenes disponibles" && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="space-y-3">{orders.map((x) => (
            <button key={x.id} onClick={() => setSel(x.id)} className={cn("w-full rounded-3xl bg-card p-4 text-left", sel === x.id && "ring-2 ring-primary")}>
              <div className="flex justify-between"><span className="text-xs text-muted-foreground">{x.plant}</span><PriorityBadge p={x.priority} /></div>
              <p className="mt-2 font-semibold">{x.title}</p><p className="text-xs text-muted-foreground">{x.type} · {x.urgency} · {x.slaHours} h</p>
            </button>))}
          </div>
          <Card>
            <p className="text-xs text-muted-foreground">{o.id} · {o.plant}</p>
            <h2 className="font-display text-2xl font-bold">{o.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{o.detail}</p>
            <div className="mt-4"><SlaBar elapsed={o.elapsedHours} total={o.slaHours} /></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-sm"><span className="text-muted-foreground">Lo hago por</span><input defaultValue="$420" className="mt-1 w-full rounded-2xl bg-muted px-4 py-2.5 outline-none" /></label>
              <label className="text-sm"><span className="text-muted-foreground">Lo tengo listo en</span><input defaultValue="18 horas" className="mt-1 w-full rounded-2xl bg-muted px-4 py-2.5 outline-none" /></label>
            </div>
            <div className="mt-4 flex gap-2">
              <button className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Enviar oferta</button>
              <button className="rounded-full border border-border px-5 py-2 text-sm">Chatear con la planta</button>
            </div>
          </Card>
        </div>
      )}
      {tab === "Mis ofertas" && (
        <div className="grid gap-3 md:grid-cols-3">{offers.map((f) => (
          <Card key={f.id}>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", f.st === "Aceptada" ? "bg-primary text-primary-foreground" : f.st === "Rechazada" ? "bg-muted text-muted-foreground" : "bg-amber text-primary-foreground")}>{f.st}</span>
            <p className="mt-3 text-xs text-muted-foreground">{f.id}</p><p className="font-semibold">{f.t}</p>
            <div className="mt-3 flex justify-between font-display text-xl font-bold"><span>{f.price}</span><span className="text-muted-foreground">{f.time}</span></div>
          </Card>))}
        </div>
      )}
      {tab === "Inventario" && (
        <div className="max-w-2xl">
          <Card><p className="mb-4 font-semibold">Inventario</p><div className="space-y-4">{inventory.map((i) => (
            <div key={i.name}><div className="mb-1 flex justify-between text-sm"><span>{i.name}</span><span className="text-muted-foreground">{i.qty} {i.unit}</span></div><Bar value={i.level} tone={i.level < 30 ? "amber" : "mint"} /></div>))}</div></Card>
        </div>
      )}
      {tab === "Seguimiento" && <Tracking role="vendedor" />}
      <ActionZone title="Requiere tu acción">
        <div className="grid gap-3 md:grid-cols-3">
          {[["Iniciar fabricación OC-2041", "Pago confirmado"], ["Recibir acero 4140", "Camión R-118 llega 13:30"], ["Responder a Plásticos Los Guayos", "Te pidieron rebajar tiempo"]].map(([t, d]) => (
            <div key={t} className="rounded-2xl bg-inverse-muted p-4"><p className="font-semibold">{t}</p><p className="text-sm opacity-60">{d}</p></div>))}
        </div>
      </ActionZone>
    </Shell>
  );
}
