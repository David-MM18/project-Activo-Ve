import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell, PageTitle, Kpi, Card, Pills, PriorityBadge, SlaBar, Avatars, ActionZone } from "@/components/av/ui";
import { orders, expressResults, fabResults, providers as mockProviders, type Provider } from "@/lib/data";
import { cn } from "@/lib/utils";
import { Tracking } from "@/components/av/Tracking";
import { MultiPills, type Urgency } from "@/components/av/WorkshopSearch";
import { formatMoney, sampleRate } from "@/lib/currency";
import { Payment } from "@/components/av/Payment";
import { Button } from "@/components/ui/button";
import { LoaderCircle } from "lucide-react";
import { DeliveryConfirmation } from "@/components/av/DeliveryConfirmation";
import { useDeliverySession } from "@/components/av/DeliverySession";
import {
  fetchOrdenesOperativas,
  fetchTalleres,
  isSupabaseConfigured,
  type OrdenOperativa,
  type TallerRow,
} from "@/lib/api";
import { ChatModal } from "@/components/av/ChatModal";
import { ProviderResults } from "@/components/av/ProviderResults";

export const Route = createFileRoute("/planta")({
  head: () => ({ meta: [
    { title: "Planta · activo-ve" }, { name: "description", content: "Órdenes críticas, chat con talleres y resultados Express o Fabricación." },
    { property: "og:title", content: "Planta · activo-ve" }, { property: "og:description", content: "Órdenes críticas, chat con talleres y resultados Express o Fabricación." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Planta,
});

const tabs = ["Órdenes activas", "Seguimiento", "Nueva orden crítica"] as const;
const steps = ["Chat", "Presupuesto", "Factura", "Pago"] as const;

function Planta() {
  const { journey } = useDeliverySession();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Órdenes activas");
  const [sel, setSel] = useState(orders[0]?.id ?? "");
  const [step, setStep] = useState(0);
  const [reales, setReales] = useState<OrdenOperativa[] | null>(null);
  const o = orders.find((x) => x.id === sel);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    fetchOrdenesOperativas()
      .then((rows) => { if (!cancelled) setReales(rows); })
      .catch(() => { if (!cancelled) setReales([]); });
    return () => { cancelled = true; };
  }, []);

  const hayReales = (reales?.length ?? 0) > 0;
  if (!o) return null;
  return (
    <Shell>
      <PageTitle kicker="Alimentos del Centro · Zona Industrial Valencia" title="Panel de planta" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi label="Órdenes activas" value="4" hint="1 crítica en curso" bar={40} />
        <Kpi label="Tiempo medio de respuesta" value="23 min" hint="Desde la falla al match" bar={80} tone="mint" />
        <Kpi label="Órdenes cerca del límite" value="1" hint="OC-2030 al 83% del tiempo" bar={83} tone="amber" />
      </div>
      <Pills options={tabs} value={tab} onChange={setTab} />
      {tab === "Nueva orden crítica" ? <NewOrder /> : tab === "Seguimiento" ? null : hayReales ? (
        <OrdenesOperativas reales={reales ?? []} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="space-y-3">
            {orders.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={cn("w-full rounded-3xl bg-card p-4 text-left transition", sel === x.id && "ring-2 ring-primary")}>
                <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{x.id} · {x.type}</span><PriorityBadge p={x.priority} /></div>
                <p className="mt-2 font-semibold">{x.title}</p>
                <div className="mt-3"><SlaBar elapsed={x.elapsedHours} total={x.slaHours} /></div>
              </button>
            ))}
          </div>
          <div className="space-y-6">
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs text-muted-foreground">{o.id} · {o.status}</p><h2 className="font-display text-2xl font-bold">{o.title}</h2></div>
                <div className="flex items-center gap-3"><span className="rounded-full border border-border px-3 py-1 text-xs">{o.urgency}</span><PriorityBadge p={o.priority} /><Avatars people={o.people} /></div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{o.detail}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Stat l="Severidad" v={o.priority === "critica" ? "Línea detenida" : o.priority === "alta" ? "Riesgo de parada" : "Preventivo"} />
                <Stat l="Tiempo estipulado" v={`${o.slaHours} h`} />
                <Stat l="Restante" v={`${o.slaHours - o.elapsedHours} h`} />
              </div>
            </Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Results title="Express · tienen la pieza cerca" tone="primary" items={expressResults.map((r) => ({ n: r.name, a: `${r.distance} · ${r.stock}`, b: `Llega en ${r.eta}`, r: r.rating }))} />
              <Results title="Fabricación · la pueden construir" tone="mint" items={fabResults.map((r) => ({ n: r.name, a: `${r.distance} · ${r.capacity}`, b: `Listo en ${r.eta}`, r: r.rating }))} />
            </div>
            <Card key={`${sel}-${step}`}>
              <div className="mb-4 flex flex-wrap gap-2">
                {steps.map((s, i) => (
                  <button key={s} onClick={() => setStep(i)} className={cn("rounded-full px-3 py-1 text-xs font-semibold", i === step ? "bg-primary text-primary-foreground" : i < step ? "bg-secondary" : "border border-border text-muted-foreground")}>{i + 1}. {s}</button>
                ))}
              </div>
              {step === 0 && <ChatModal />}
              {step === 1 && <Quote onNext={() => setStep(2)} />}
              {step === 2 && <Invoice onNext={() => setStep(3)} />}
              {step === 3 && <Payment orderId={o.id} />}
            </Card>
          </div>
        </div>
      )}
      {tab === "Seguimiento" && <>
        <section className="mb-6 border-b border-border pb-5">
          <h2 className="mb-3 font-display text-xl font-bold">Confirmar recepción por QR</h2>
          {journey.active ? <div className="max-w-lg space-y-3"><p className="text-sm text-muted-foreground">{journey.active.id} · {journey.active.from} → {journey.active.to} · Entrega de ejemplo</p><DeliveryConfirmation route={journey.active} role="comprador" canComplete /></div> : <p className="text-sm text-muted-foreground">Sin entregas pendientes de recepción.</p>}
          {journey.proofs.map((proof) => <p key={proof.routeId} role="status" className="mt-3 text-sm text-mint">{proof.routeId} · Recepción confirmada por {proof.receiver} · Firma simulada</p>)}
        </section>
        <Tracking role="comprador" />
      </>}
      <ActionZone title="Requiere tu acción">
        <div className="grid gap-3 md:grid-cols-3">
          <Todo t="Aprobar presupuesto" d="Tornería H. Pérez · $420 (Bs a tasa del día) · 18 h" />
          <Todo t="Confirmar pago" d="Factura F-0098 pendiente" />
          <Todo t="Recibir en planta" d="OC-2039 llega en 2 h" />
        </div>
      </ActionZone>
    </Shell>
  );
}

function Stat({ l, v }: { l: string; v: string }) {
  return <div className="rounded-2xl bg-muted p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-lg font-bold">{v}</p></div>;
}
function Todo({ t, d }: { t: string; d: string }) {
  return <div className="rounded-2xl bg-inverse-muted p-4"><p className="font-semibold">{t}</p><p className="text-sm opacity-60">{d}</p><button className="mt-3 rounded-full bg-inverse-foreground px-4 py-1.5 text-xs font-semibold text-inverse">Resolver</button></div>;
}
function Results({ title, items, tone }: { title: string; tone: "primary" | "mint"; items: { n: string; a: string; b: string; r: number }[] }) {
  return (
    <Card>
      <p className={cn("mb-3 text-sm font-semibold", tone === "primary" ? "text-primary" : "text-mint")}>{title}</p>
      <div className="space-y-2">
        {items.map((i) => (
          <div key={i.n} className="rounded-2xl bg-muted p-3">
            <div className="flex justify-between"><p className="font-semibold">{i.n}</p><span className="text-xs text-muted-foreground">★ {i.r}</span></div>
            <p className="text-xs text-muted-foreground">{i.a}</p>
            <div className="mt-2 flex items-center justify-between"><span className="text-sm font-semibold">{i.b}</span><button className="rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background">Abrir chat</button></div>
          </div>
        ))}
      </div>
    </Card>
  );
}
function CurrencyToggle({ cur, setCur }: { cur: "USD" | "Bs"; setCur: (c: "USD" | "Bs") => void }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{sampleRate.source} · {sampleRate.date}: Bs {sampleRate.bsPerUsd} por $</span>
      <div className="flex gap-1 rounded-full bg-muted p-1">{(["USD", "Bs"] as const).map((c) => (
        <button key={c} onClick={() => setCur(c)} className={cn("rounded-full px-3 py-0.5 font-semibold", cur === c ? "bg-primary text-primary-foreground" : "")}>{c}</button>))}</div>
    </div>
  );
}
function Quote({ onNext }: { onNext: () => void }) {
  const [cur, setCur] = useState<"USD" | "Bs">("USD");
  return (<><CurrencyToggle cur={cur} setCur={setCur} />
    <div className="grid gap-3 sm:grid-cols-3">
      <Stat l="Lo hago por" v={formatMoney(420, cur)} /><Stat l="Listo en" v="18 horas" /><Stat l="Incluye" v="Flete retorno" />
      <button onClick={onNext} className="rounded-full bg-primary py-2 text-sm font-semibold text-primary-foreground sm:col-span-3">Aceptar y generar factura</button>
    </div></>
  );
}
function Invoice({ onNext }: { onNext: () => void }) {
  const [cur, setCur] = useState<"USD" | "Bs">("USD");
  return (
    <div className="space-y-2 text-sm"><CurrencyToggle cur={cur} setCur={setCur} />
      <div className="flex justify-between"><span className="text-muted-foreground">Factura</span><span>F-0098</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Fabricación eje 4140</span><span>{formatMoney(380, cur)}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">Flete de retorno (50%)</span><span>{formatMoney(40, cur)}</span></div>
      <div className="flex justify-between border-t border-border pt-2 font-display text-lg font-bold"><span>Total</span><span>{formatMoney(420, cur)}</span></div>
      <Button onClick={onNext} className="mt-2 w-full rounded-full">Elegir método de pago</Button>
    </div>
  );
}
function tallerToProvider(t: TallerRow): Provider {
  const skills = [t.procesos.slice(0, 2).join(" · "), t.materiales_maneja.slice(0, 2).join(" · ")]
    .filter(Boolean)
    .join(" · ");
  return {
    id: `taller-${t.id}`,
    name: t.nombre,
    zone: t.zona_industrial,
    distance: "—",
    eta: `${t.tiempo_fabricacion_hrs} h`,
    kind: "fabricacion",
    detail: skills || "Fabricación a medida",
    priceUsd: t.tarifa_estimada_usd,
    rating: 4.7, // demo: los talleres no tienen rating en el schema
  };
}

/** Órdenes reales de la base (v_ordenes_operativas) con sus relaciones. */
function OrdenesOperativas({ reales }: { reales: OrdenOperativa[] }) {
  const [selId, setSelId] = useState(reales[0]?.id ?? "");
  const o = reales.find((r) => r.id === selId) ?? reales[0];
  if (!o) return null;

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <div className="space-y-3">
        {reales.map((r) => (
          <button key={r.id} onClick={() => setSelId(r.id)} className={cn("w-full rounded-3xl bg-card p-4 text-left transition", selId === r.id && "ring-2 ring-primary")}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{r.codigo_orden}</span>
              <EstadoBadge estado={r.estado} />
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-semibold">{r.descripcion_falla}</p>
            <p className="mt-2 text-xs text-muted-foreground">{r.planta_nombre}</p>
          </button>
        ))}
      </div>

      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">{o.codigo_orden} · {o.estado}</p>
              <h2 className="font-display text-2xl font-bold">{o.planta_nombre}</h2>
            </div>
            <span className="rounded-full border border-border px-3 py-1 text-xs">{o.ubicacion_planta}</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{o.descripcion_falla}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Stat l="Costo de parada" v={`${formatMoney(o.costo_parada_hora_usd, "USD")}/h`} />
            <Stat l="Parada base" v={`${o.horas_parada_evitadas} h`} />
            <Stat l="Ciclo total" v={o.tiempo_total_ciclo_hrs != null ? `${o.tiempo_total_ciclo_hrs} h` : "—"} />
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-3">
          <RelacionCard
            title="Taller"
            tone="primary"
            value={o.taller_nombre ?? "Sin asignar"}
            detail={o.taller_zona ? `${o.taller_zona} · ${o.taller_tiempo_hrs ?? 0} h · ${formatMoney(o.taller_tarifa_usd ?? 0, "USD")}` : undefined}
          />
          <RelacionCard
            title="Flete de retorno"
            tone="mint"
            value={o.flete_codigo ?? "Sin asignar"}
            detail={o.flete_ruta ? `${o.flete_ruta} · ida ${o.flete_eta_ida_taller_hrs ?? 0} h · retorno ${o.flete_eta_retorno_empresa_hrs ?? 0} h` : undefined}
          />
          <RelacionCard
            title="Técnico"
            tone="amber"
            value={o.tecnico_nombre ?? "Sin asignar"}
            detail={o.tecnico_especialidad ?? undefined}
          />
        </div>

        <Card>
          <p className="mb-3 text-sm font-semibold text-primary">Economía del ciclo</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat l="Parada evitada" v={o.valor_parada_evitada_usd != null ? formatMoney(o.valor_parada_evitada_usd, "USD") : "—"} />
            <Stat l="Costo logística (Uber)" v={o.costo_logistica_usd != null ? formatMoney(o.costo_logistica_usd, "USD") : "—"} />
            <Stat l="Costo fabricación" v={o.costo_fabricacion_usd != null ? formatMoney(o.costo_fabricacion_usd, "USD") : "—"} />
          </div>
          {o.impacto_neto_usd != null && (
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-muted p-4">
              <span className="text-sm text-muted-foreground">Impacto neto</span>
              <span className="font-display text-2xl font-bold text-primary">{formatMoney(o.impacto_neto_usd, "USD")}</span>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function EstadoBadge({ estado }: { estado: string }) {
  const c = estado === "abierta" ? "bg-amber text-primary-foreground" : estado === "en_proceso" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground";
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", c)}>{estado.replace("_", " ")}</span>;
}

function RelacionCard({ title, tone, value, detail }: { title: string; tone: "primary" | "mint" | "amber"; value: string; detail?: string | undefined }) {
  return (
    <Card>
      <p className={cn("text-sm font-semibold", tone === "primary" ? "text-primary" : tone === "mint" ? "text-mint" : "text-amber")}>{title}</p>
      <p className="mt-2 font-display text-lg font-bold">{value}</p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
    </Card>
  );
}

function NewOrder() {
  const [urg, setUrg] = useState<Urgency[]>(["Express"]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [providerList, setProviderList] = useState<Provider[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function handleSearch() {
    setLoading(true);
    setErr(null);
    setProviderList([]);

    if (isSupabaseConfigured) {
      try {
        const talleres = await fetchTalleres();
        setProviderList([
          ...mockProviders.filter((p) => p.kind === "express"),
          ...talleres.map(tallerToProvider),
        ]);
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
        setProviderList(mockProviders);
      } finally {
        setLoading(false);
      }
      return;
    }

    timer.current = setTimeout(() => {
      setProviderList(mockProviders);
      setLoading(false);
    }, 650);
  }

  return (
    <div className="space-y-4">
      <Card className="max-w-3xl">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm"><span className="text-muted-foreground">¿Qué falló?</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej. eje del reductor, línea 3" className="mt-1 w-full rounded-2xl bg-muted px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary" /></label>
          <Field l="Tipo" p="Repuesto / Fabricación / Insumo" />
          <Field l="Severidad" p="Línea detenida" />
          <Field l="Tiempo máximo aceptable" p="18 horas" />
        </div>
        <p className="mb-2 mt-5 text-sm text-muted-foreground">Urgencia (puedes elegir varias)</p>
        <div className="mb-5"><MultiPills value={urg} onChange={setUrg} /></div>
        <Button disabled={loading} onClick={handleSearch} className="rounded-full" size="lg">
          {loading && <LoaderCircle className="av-spin" />}
          {loading ? "Consultando…" : "Buscar proveedores"}
        </Button>
      </Card>
      {loading && <div role="status" aria-label="Consultando" className="grid gap-3 md:grid-cols-2">{[1, 2].map((n) => <div key={n} className="av-skeleton h-36 rounded-lg bg-muted" />)}</div>}
      {err && <Card className="max-w-3xl"><p className="text-sm font-semibold text-amber">No se pudo consultar</p><p className="mt-1 text-xs text-muted-foreground">{err}</p></Card>}
      {providerList.length > 0 ? (
        <div className="av-enter">
          <ProviderResults providers={providerList} />
        </div>
      ) : (
        !loading && !err && (
          <p className="text-sm text-muted-foreground">
            Escribe la falla y pulsa "Buscar proveedores" para ver quién tiene la pieza y quién la fabrica.
          </p>
        )
      )}
    </div>
  );
}

function Field({ l, p }: { l: string; p: string }) {
  return <label className="block text-sm"><span className="text-muted-foreground">{l}</span><input placeholder={p} className="mt-1 w-full rounded-2xl bg-muted px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary" /></label>;
}
