import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell, PageTitle, Kpi, Card, Pills, Bar, ActionZone } from "@/components/av/ui";
import { DriverMap } from "@/components/av/DriverMap";
import { routes } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckCheck, ListOrdered, ArrowRight, Truck, RotateCcw } from "lucide-react";
import { acceptanceBlock } from "@/lib/driver-routes";
import { chosenDriverFare, suggestedDriverFare } from "@/lib/driver-pricing";
import { formatMoney } from "@/lib/currency";
import { Input } from "@/components/ui/input";
import { availableLoad } from "@/lib/driver-load";
import { DeliveryConfirmation } from "@/components/av/DeliveryConfirmation";
import { useDeliverySession } from "@/components/av/DeliverySession";

export const Route = createFileRoute("/conductor")({
  head: () => ({ meta: [
    { title: "Conductor · activo-ve" }, { name: "description", content: "Publica espacio libre y rutas de retorno en el corredor Puerto Cabello – Valencia – Caracas." },
    { property: "og:title", content: "Conductor · activo-ve" }, { property: "og:description", content: "Publica espacio libre y rutas de retorno en el corredor Puerto Cabello – Valencia – Caracas." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Conductor,
});
const tabs = ["Seguimiento de entrega", "Rutas de retorno", "Publicar espacio libre"] as const;

function Conductor() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Seguimiento de entrega");
  const [maxKg, setMaxKg] = useState("3500");
  const [loadedKg, setLoadedKg] = useState("2100");
  const load = maxKg.trim() && loadedKg.trim() ? availableLoad(Number(maxKg), Number(loadedKg)) : null;
  const space = load?.percent ?? 0;
  const [publishedLoad, setPublishedLoad] = useState({ kg: 1400, percent: 40 });
  const [customFare, setCustomFare] = useState<string | null>(null);
  const fare = chosenDriverFare(space, customFare);
  const { journey, dispatch } = useDeliverySession();
  const [notice, setNotice] = useState("");
  const active = journey.active;
  const nextOrigin = journey.queue.at(-1)?.to ?? active?.to;

  return (
    <Shell>
      <PageTitle kicker="Carlos Mendoza · Camión 350 · Placa A12BC3D" title="Panel del conductor" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi label="Carga disponible publicada" value={`${publishedLoad.percent.toLocaleString("es-VE", { maximumFractionDigits: 1 })}%`} hint={`${publishedLoad.kg.toLocaleString("es-VE")} kg · Caracas → Valencia`} bar={publishedLoad.percent} />
        <Kpi label="Viajes de retorno este mes" value="9" hint="Ninguno vacío" bar={90} tone="mint" />
        <Kpi label="Entrega actual" value={active ? (active.id === "R-118" ? "55%" : "0%") : "—"} hint={active ? `${active.id} · ${active.from} → ${active.to}` : "Sin ruta activa"} bar={active?.id === "R-118" ? 55 : 0} tone="amber" />
      </div>
      <Pills options={tabs} value={tab} onChange={setTab} />
      {notice && <p role="status" className="mb-4 text-sm text-mint">{notice} · Beta</p>}
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <span className="flex items-center gap-2 text-primary"><Truck className="h-4 w-4" />{active ? `En curso: ${active.id}` : "Sin ruta activa"}</span>
        <span className="flex items-center gap-2 text-muted-foreground"><ListOrdered className="h-4 w-4" />En cola: {journey.queue.length}</span>
        {nextOrigin && <span className="text-muted-foreground">Próxima recogida: {nextOrigin}</span>}
      </div>
      {journey.queue.length > 0 && <section className="mb-6 border-y border-border py-4" aria-label="Rutas en cola">
        <h2 className="mb-3 font-semibold">Rutas en cola</h2>
        <ol className="space-y-3">{journey.queue.map((route, index) => <li key={route.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{index + 1}. {route.id} · {route.from} → {route.to}</span>
          <span className="text-muted-foreground">Espera la entrega de {index === 0 ? active?.id : journey.queue[index - 1]?.id}</span>
          <div><DeliveryConfirmation route={route} role="conductor" canComplete={false} /></div>
        </li>)}</ol>
      </section>}
      {tab === "Seguimiento de entrega" && (
        active ? <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0"><p className="mb-3 text-sm text-muted-foreground">Corredor Puerto Cabello – Valencia – Caracas · ARC</p><DriverMap routeId={active.id} from={active.from} to={active.to} /></div>
          <Card className="space-y-3">
            <p className="text-xs text-muted-foreground">{active.id}{active.id === "R-118" ? " · OC-2041" : " · Entrega de ejemplo"}</p><p className="font-display text-xl font-bold">{active.id === "R-118" ? "Acero 4140 → Tornería H. Pérez" : `${active.from} → ${active.to}`}</p>
            {(active.id === "R-118" ? [["Recogido en Caracas", true], ["Peaje Tazón", true], ["La Victoria", false], ["Entrega en San Diego", false]] : [[`Recogida en ${active.from}`, false], [`Entrega en ${active.to}`, false]]).map(([l, d]) => (
              <div key={l as string} className="flex items-center gap-3 text-sm"><span className={cn("h-3 w-3 rounded-full", d ? "bg-primary" : "bg-muted")} />{l}</div>))}
            <DeliveryConfirmation route={active} role="conductor" canComplete />
            <p className="text-xs text-muted-foreground">Pendiente de confirmación del comprador por QR.</p>
          </Card>
        </div> : <section className="py-10 text-center"><CheckCheck className="mx-auto mb-3 h-8 w-8 text-mint" /><h2 className="font-display text-xl font-bold">Entregas finalizadas</h2><Button variant="outline" className="mt-4" onClick={() => setTab("Rutas de retorno")}><ArrowRight />Ver rutas disponibles</Button></section>
      )}
      {tab === "Rutas de retorno" && (
        <div className="grid gap-3 md:grid-cols-3">{routes.map((r) => (
          <Card key={r.id}>
            <div className="flex justify-between text-xs text-muted-foreground"><span>{r.id}</span><span>{r.departs}</span></div>
            <p className="mt-2 font-display text-xl font-bold">{r.from} → {r.to}</p>
            <p className="text-sm text-muted-foreground">{r.driver}</p>
            <div className="mt-3"><div className="mb-1 flex justify-between text-xs"><span>Espacio libre</span><span>{r.space}%</span></div><Bar value={r.space} tone="mint" /></div>
             <p className={cn("mt-3 text-xs font-semibold", active?.id === r.id ? "text-amber" : "text-primary")}>{active?.id === r.id ? "En curso" : journey.queue.some((item) => item.id === r.id) ? "En cola" : journey.completed.some((item) => item.id === r.id) ? "Entregada" : "Disponible"}</p>
             <div className="mt-4 space-y-2">
               <Button className="w-full rounded-full" disabled={acceptanceBlock(journey, r) !== null} onClick={() => {
                 dispatch({ type: "accept", route: r });
                 setNotice(active ? `${r.id} aceptada en cola.` : `${r.id} aceptada y en curso.`);
               }}><ArrowRight />{acceptanceBlock(journey, r) ?? (active ? "Aceptar en cola" : "Aceptar ruta")}</Button>
               {nextOrigin && r.from !== nextOrigin && !journey.completed.some((item) => item.id === r.id) && active?.id !== r.id && <p className="text-xs text-muted-foreground">La recogida debe comenzar en {nextOrigin}.</p>}
             </div>
          </Card>))}
        </div>
      )}
      {tab === "Publicar espacio libre" && (
        <Card className="max-w-2xl space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {["Origen: Caracas", "Destino: Valencia", "Salida: Hoy 08:30"].map((p) => <input key={p} placeholder={p} className="rounded-2xl bg-muted px-4 py-2.5 text-sm outline-none" />)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><label htmlFor="vehicle-max-kg" className="text-sm font-semibold">Carga máxima del vehículo (kg)</label><Input id="vehicle-max-kg" type="number" min="0.01" step="0.01" value={maxKg} onChange={(event) => setMaxKg(event.target.value)} /></div>
            <div className="space-y-2"><label htmlFor="vehicle-loaded-kg" className="text-sm font-semibold">Carga que ya lleva (kg)</label><Input id="vehicle-loaded-kg" type="number" min="0" step="0.01" value={loadedKg} onChange={(event) => setLoadedKg(event.target.value)} /></div>
          </div>
          {load ? <div aria-live="polite"><div className="mb-2 flex flex-wrap justify-between gap-2 text-sm"><span>Carga disponible por peso</span><span className="font-bold">{load.kg.toLocaleString("es-VE")} kg · {space.toLocaleString("es-VE", { maximumFractionDigits: 1 })}%</span></div><Bar value={space} tone="mint" /></div> : <p role="alert" className="text-sm text-amber">Revisa los pesos: la carga actual no puede superar el máximo del vehículo.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Monto recomendado · Ejemplo: <span className="font-semibold text-foreground">{formatMoney(suggestedDriverFare(space), "USD")}</span></p>
            <Button variant="outline" size="sm" onClick={() => setCustomFare(null)}><RotateCcw />Usar recomendado</Button>
          </div>
          <div className="space-y-2">
            <label htmlFor="driver-fare" className="text-sm font-semibold">Tu tarifa (USD)</label>
            <Input id="driver-fare" type="number" min="0.01" step="0.01" inputMode="decimal" value={customFare ?? suggestedDriverFare(space)} onChange={(event) => setCustomFare(event.target.value)} aria-invalid={fare === null} />
            {fare === null && <p role="alert" className="text-sm text-amber">Ingresa un monto mayor que cero.</p>}
          </div>
          <Button className="rounded-full" disabled={fare === null || !load || load.kg === 0} onClick={() => { if (fare !== null && load && load.kg > 0) { setPublishedLoad(load); setNotice(`Carga disponible publicada: ${load.kg.toLocaleString("es-VE")} kg, con tu tarifa de ${formatMoney(fare, "USD")}.`); } }}>Publicar espacio</Button>
        </Card>
      )}
      <ActionZone title="Requiere tu acción">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl bg-inverse-muted p-4"><p className="font-semibold">{active ? `Completar ${active.id}` : "Buscar próxima entrega"}</p><p className="text-sm opacity-60">{active ? `${active.from} → ${active.to}` : `${journey.completed.length} entregas finalizadas`}</p></div>
          <div className="rounded-2xl bg-inverse-muted p-4"><p className="font-semibold">Próxima entrega en cola</p><p className="text-sm opacity-60">{journey.queue[0] ? `${journey.queue[0].id} · ${journey.queue[0].from} → ${journey.queue[0].to}` : "Sin entregas en espera"}</p></div>
        </div>
      </ActionZone>
      {journey.proofs.length > 0 && <section className="mt-6 border-t border-border pt-4"><h2 className="mb-3 font-semibold">Entregas confirmadas · Beta</h2>{journey.proofs.map((proof) => <div key={proof.routeId} className="mb-3 text-sm"><p>{proof.routeId} · Recibida por {proof.receiver}</p><p className="break-all text-muted-foreground">{proof.evidenceName} · QR leído · Firma simulada</p></div>)}</section>}
    </Shell>
  );
}
