import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell, PageTitle, Kpi, Card, Pills, Bar } from "@/components/av/ui";
import { DriverMap } from "@/components/av/DriverMap";
import { LocationPicker } from "@/components/av/LocationPicker";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckCheck, ListOrdered, ArrowRight, Truck, LoaderCircle } from "lucide-react";
import { formatMoney } from "@/lib/currency";
import { Input } from "@/components/ui/input";
import { availableLoad } from "@/lib/driver-load";
import { DeliveryConfirmation } from "@/components/av/DeliveryConfirmation";
import { useDeliverySession } from "@/components/av/DeliverySession";
import {
  fetchEnvios,
  fetchFletes,
  publicarFleteRetorno,
  type FleteRow,
  type ShipmentRow,
} from "@/lib/api";
import { Tracking } from "@/components/av/Tracking";
import { fetchRoute, formatDistance, formatDuration } from "@/lib/routing";

export const Route = createFileRoute("/conductor")({
  head: () => ({
    meta: [
      { title: "Conductor · activo-ve" },
      {
        name: "description",
        content:
          "Publica espacio libre y rutas de retorno en el corredor Puerto Cabello – Valencia – Caracas.",
      },
      { property: "og:title", content: "Conductor · activo-ve" },
      {
        property: "og:description",
        content:
          "Publica espacio libre y rutas de retorno en el corredor Puerto Cabello – Valencia – Caracas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Conductor,
});
const tabs = [
  "Envíos asignados",
  "Transportes disponibles",
  "Publicar espacio libre",
  "Seguimiento QR (demo)",
] as const;

function Conductor() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Envíos asignados");
  const [maxKg, setMaxKg] = useState("");
  const [loadedKg, setLoadedKg] = useState("");
  const load =
    maxKg.trim() && loadedKg.trim() ? availableLoad(Number(maxKg), Number(loadedKg)) : null;
  const space = load?.percent ?? 0;
  const [empresa, setEmpresa] = useState("");
  const [codigoUnidad, setCodigoUnidad] = useState("");
  const [tipoUnidad, setTipoUnidad] = useState("Furgón");
  const [origenNombre, setOrigenNombre] = useState("");
  const [destinoNombre, setDestinoNombre] = useState("");
  const [origen, setOrigen] = useState<{ lat: number; lng: number } | null>(null);
  const [destino, setDestino] = useState<{ lat: number; lng: number } | null>(null);
  const [salida, setSalida] = useState(() => {
    const date = new Date();
    date.setHours(date.getHours() + 1, 0, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [tarifaRegular, setTarifaRegular] = useState("");
  const [tarifaBase, setTarifaBase] = useState("");
  const [tarifaHora, setTarifaHora] = useState("");
  const [routeQuote, setRouteQuote] = useState<{ idaKm: number; idaMin: number; retornoKm: number; retornoMin: number } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const { journey } = useDeliverySession();
  const [notice, setNotice] = useState("");
  const [fletes, setFletes] = useState<FleteRow[]>([]);
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [selectedFleteId, setSelectedFleteId] = useState("");
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchFletes(true), fetchEnvios()])
      .then(([freightRows, shipmentRows]) => {
        if (cancelled) return;
        setFletes(freightRows);
        setShipments(shipmentRows);
        setSelectedFleteId((current) =>
          freightRows.some((row) => row.id === current)
            ? current
            : (shipmentRows.find((row) => row.flete_id)?.flete_id ?? freightRows[0]?.id ?? ""),
        );
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setNotice(
            error instanceof Error ? error.message : "No se pudieron cargar los transportes.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const selectedFreight = fletes.find((freight) => freight.id === selectedFleteId);
  const availableFreight = fletes.filter((freight) => freight.estado === "en_ruta");
  const averageFreeSpace = availableFreight.length
    ? Math.round(availableFreight.reduce((total, freight) => total + freight.espacio_disponible_pct, 0) / availableFreight.length)
    : 0;
  const estimatedReturnFare = routeQuote
    ? Number(tarifaBase) + Number(tarifaHora) * ((routeQuote.idaMin + routeQuote.retornoMin) / 60)
    : null;
  const active = journey.active;
  const nextOrigin = journey.queue.at(-1)?.to ?? active?.to;

  async function publishRoute() {
    setPublishError("");
    setNotice("");
    if (!empresa.trim() || !codigoUnidad.trim() || !tipoUnidad.trim()) {
      setPublishError("Completa el transportista, el código de unidad y el tipo de vehículo.");
      return;
    }
    if (!load || load.kg <= 0 || !origen || !destino) {
      setPublishError("Revisa el peso disponible y marca origen y destino en los mapas.");
      return;
    }
    if (Number(tarifaRegular) <= 0 || Number(tarifaBase) < 0 || Number(tarifaHora) <= 0) {
      setPublishError("Indica una tarifa regular y una tarifa por hora mayores que cero; la base puede ser cero.");
      return;
    }
    setPublishing(true);
    try {
      const [ida, retorno] = await Promise.all([
        fetchRoute([origen, destino]),
        fetchRoute([destino, origen]),
      ]);
      if (!ida || !retorno) throw new Error("No se pudo calcular la ruta. Revisa tu conexión e intenta otra vez.");
      const idaHoras = Math.max(0.1, ida.durationMin / 60);
      const retornoHoras = Math.max(0.1, retorno.durationMin / 60);
      const fare = Number(tarifaBase) + Number(tarifaHora) * (idaHoras + retornoHoras);
      setRouteQuote({
        idaKm: ida.distanceKm,
        idaMin: ida.durationMin,
        retornoKm: retorno.distanceKm,
        retornoMin: retorno.durationMin,
      });
      if (Number(tarifaRegular) < fare) {
        throw new Error(`La tarifa regular debe ser igual o mayor que la tarifa de retorno estimada (${formatMoney(fare, "USD")}).`);
      }
      const created = await publicarFleteRetorno({
        codigoUnidad: codigoUnidad.trim(),
        transportista: empresa.trim(),
        tipoUnidad: tipoUnidad.trim(),
        origenNombre: origenNombre.trim() || "Origen seleccionado en mapa",
        destinoNombre: destinoNombre.trim() || "Destino seleccionado en mapa",
        origenLatitud: origen.lat,
        origenLongitud: origen.lng,
        destinoLatitud: destino.lat,
        destinoLongitud: destino.lng,
        salidaEstimada: new Date(salida).toISOString(),
        cargaMaximaKg: Number(maxKg),
        cargaActualKg: Number(loadedKg),
        cargaDisponibleKg: load.kg,
        tarifaRegularUsd: Number(tarifaRegular),
        tarifaRetornoUsd: fare,
        tarifaBaseUsd: Number(tarifaBase),
        tarifaHoraUsd: Number(tarifaHora),
        etaIdaHoras: idaHoras,
        etaRetornoHoras: retornoHoras,
      });
      setFletes((current) => [created, ...current]);
      setSelectedFleteId(created.id);
      setNotice(`${created.codigo_unidad} quedó publicado en Supabase como ruta disponible.`);
    } catch (cause) {
      setPublishError(cause instanceof Error ? cause.message : "No se pudo publicar el transporte.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <Shell>
      <PageTitle kicker="Carlos Mendoza · Camión 350 · Placa A12BC3D" title="Panel del conductor" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Kpi
          label="Unidades disponibles"
          value={String(availableFreight.length)}
          hint="Espacio de retorno registrado en Supabase"
          bar={fletes.length ? 65 : 0}
        />
        <Kpi
          label="Envíos relacionados"
          value={String(shipments.length)}
          hint="Planta, proveedor y transporte"
          bar={shipments.length ? 65 : 0}
          tone="mint"
        />
        <Kpi
          label="Espacio libre promedio"
          value={`${averageFreeSpace}%`}
          hint="Unidades disponibles en Supabase"
          bar={averageFreeSpace}
          tone="amber"
        />
      </div>
      <Pills options={tabs} value={tab} onChange={setTab} />
      {notice && <p role="status" className="mb-4 text-sm text-mint">{notice}</p>}
      {tab === "Seguimiento QR (demo)" && (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
            <span className="flex items-center gap-2 text-primary"><Truck className="h-4 w-4" />{active ? `En curso: ${active.id}` : "Sin ruta activa"}</span>
            <span className="flex items-center gap-2 text-muted-foreground"><ListOrdered className="h-4 w-4" />En cola: {journey.queue.length}</span>
            {nextOrigin && <span className="text-muted-foreground">Próxima recogida: {nextOrigin}</span>}
          </div>
          {journey.queue.length > 0 && (
        <section className="mb-6 border-y border-border py-4" aria-label="Rutas en cola">
          <h2 className="mb-3 font-semibold">Rutas en cola</h2>
          <ol className="space-y-3">
            {journey.queue.map((route, index) => (
              <li
                key={route.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {index + 1}. {route.id} · {route.from} → {route.to}
                </span>
                <span className="text-muted-foreground">
                  Espera la entrega de {index === 0 ? active?.id : journey.queue[index - 1]?.id}
                </span>
                <div>
                  <DeliveryConfirmation route={route} role="conductor" canComplete={false} />
                </div>
              </li>
            ))}
          </ol>
        </section>
          )}
        </>
      )}
      {tab === "Seguimiento QR (demo)" &&
        (active ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="min-w-0">
              <p className="mb-3 text-sm text-muted-foreground">
                Corredor Puerto Cabello – Valencia – Caracas · ARC
              </p>
              <DriverMap routeId={active.id} from={active.from} to={active.to} />
            </div>
            <Card className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {active.id}
                {active.id === "R-118" ? " · OC-2041" : " · Entrega de ejemplo"}
              </p>
              <p className="font-display text-xl font-bold">
                {active.id === "R-118"
                  ? "Acero 4140 → Tornería H. Pérez"
                  : `${active.from} → ${active.to}`}
              </p>
              {(active.id === "R-118"
                ? [
                    ["Recogido en Caracas", true],
                    ["Peaje Tazón", true],
                    ["La Victoria", false],
                    ["Entrega en San Diego", false],
                  ]
                : [
                    [`Recogida en ${active.from}`, false],
                    [`Entrega en ${active.to}`, false],
                  ]
              ).map(([l, d]) => (
                <div key={l as string} className="flex items-center gap-3 text-sm">
                  <span className={cn("h-3 w-3 rounded-full", d ? "bg-primary" : "bg-muted")} />
                  {l}
                </div>
              ))}
              <DeliveryConfirmation route={active} role="conductor" canComplete />
              <p className="text-xs text-muted-foreground">
                Pendiente de confirmación del comprador por QR.
              </p>
            </Card>
          </div>
        ) : (
          <section className="py-10 text-center">
            <CheckCheck className="mx-auto mb-3 h-8 w-8 text-mint" />
            <h2 className="font-display text-xl font-bold">Entregas finalizadas</h2>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setTab("Transportes disponibles")}
            >
              <ArrowRight />
              Ver unidades
            </Button>
          </section>
        ))}
      {tab === "Envíos asignados" && (
        <section className="space-y-4">
          <div className="max-w-xl">
            <label className="block text-sm font-medium">
              Unidad de transporte
              <select
                value={selectedFleteId}
                onChange={(event) => setSelectedFleteId(event.target.value)}
                className="mt-2 w-full rounded-xl border border-input bg-card px-3 py-2.5"
              >
                {fletes.map((freight) => (
                  <option key={freight.id} value={freight.id}>
                    {freight.codigo_unidad} · {freight.empresa_transporte} · {freight.estado}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selectedFreight && (
            <Card>
              <p className="font-display text-lg font-bold">
                {selectedFreight.codigo_unidad} · {selectedFreight.empresa_transporte}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {selectedFreight.ruta_corredor} · {selectedFreight.espacio_disponible_pct}% de
                espacio
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tarifa de retorno: {formatMoney(selectedFreight.tarifa_retorno_usd, "USD")}
              </p>
            </Card>
          )}
          {selectedFleteId ? (
            <Tracking role="transportista" fleteId={selectedFleteId} />
          ) : (
            <p className="text-sm text-muted-foreground">
              No hay transportes registrados en Supabase.
            </p>
          )}
        </section>
      )}
      {tab === "Transportes disponibles" && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold">Unidades de transporte</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Unidades y espacio cargados en Supabase. Las asignaciones se crean al aceptar un
              presupuesto.
            </p>
          </div>
          {fletes.length === 0 ? (
            <Card>
              <p className="text-sm text-muted-foreground">No hay unidades registradas.</p>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {fletes.map((flete) => (
                <Card key={flete.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {flete.codigo_unidad} · {flete.tipo_unidad}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold">
                        {flete.empresa_transporte}
                      </h3>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-semibold",
                        flete.estado === "en_ruta"
                          ? "bg-primary/15 text-primary"
                          : flete.estado === "reservado"
                            ? "bg-amber/15 text-amber"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {flete.estado === "en_ruta"
                        ? "Disponible"
                        : flete.estado === "reservado"
                          ? "Asignado"
                          : "Completado"}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{flete.ruta_corredor}</p>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span>Espacio libre</span>
                      <span>{flete.espacio_disponible_pct}%</span>
                    </div>
                    <Bar value={flete.espacio_disponible_pct} tone="mint" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tiempo estimado: {flete.eta_horas} h · Retorno: {flete.eta_retorno_horas} h
                  </p>
                  <p className="text-sm font-semibold">
                    Tarifa retorno: {formatMoney(flete.tarifa_retorno_usd, "USD")}
                  </p>
                  {flete.estado === "reservado" && (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setSelectedFleteId(flete.id);
                        setTab("Envíos asignados");
                      }}
                    >
                      Ver envío asignado
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
      {tab === "Publicar espacio libre" && (
        <div className="mx-auto max-w-5xl space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold">Publicar ruta de retorno</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Elige origen y destino. Calcularemos el tiempo en ambos sentidos y guardaremos la unidad en Supabase.
            </p>
          </div>
          <Card className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Empresa transportista" value={empresa} onChange={setEmpresa} placeholder="Nombre de la empresa" />
              <Field label="Código de unidad" value={codigoUnidad} onChange={setCodigoUnidad} placeholder="Ej. ARC-510" />
              <Field label="Tipo de vehículo" value={tipoUnidad} onChange={setTipoUnidad} placeholder="Ej. Furgón 16 t" />
              <Field label="Nombre del origen" value={origenNombre} onChange={setOrigenNombre} placeholder="Ciudad, zona o instalación" />
              <Field label="Nombre del destino" value={destinoNombre} onChange={setDestinoNombre} placeholder="Ciudad, zona o instalación" />
              <label className="block text-sm font-medium">
                Salida estimada
                <Input type="datetime-local" value={salida} onChange={(event) => setSalida(event.target.value)} className="mt-2" />
              </label>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Ubicación de origen</h3>
                <p className="text-xs text-muted-foreground">Toca el mapa o arrastra el marcador para ubicar la recogida.</p>
                <LocationPicker point={origen} onChange={setOrigen} />
              </section>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Ubicación de destino</h3>
                <p className="text-xs text-muted-foreground">Selecciona el punto de entrega real de esta ruta.</p>
                <LocationPicker point={destino} onChange={setDestino} />
              </section>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Carga máxima (kg)
                <Input type="number" min="1" step="1" value={maxKg} onChange={(event) => setMaxKg(event.target.value)} className="mt-2" />
              </label>
              <label className="block text-sm font-medium">
                Carga actual (kg)
                <Input type="number" min="0" step="1" value={loadedKg} onChange={(event) => setLoadedKg(event.target.value)} className="mt-2" />
              </label>
            </div>
            {load ? (
              <div aria-live="polite" className="rounded-2xl bg-muted p-4">
                <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                  <span>Espacio disponible por peso</span>
                  <strong>{load.kg.toLocaleString("es-VE")} kg · {space.toLocaleString("es-VE", { maximumFractionDigits: 1 })}%</strong>
                </div>
                <Bar value={space} tone="mint" />
              </div>
            ) : (
              <p role="alert" className="text-sm text-amber">La carga actual no puede superar la capacidad máxima.</p>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-sm font-medium">
                Tarifa regular (USD)
                <Input type="number" min="0.01" step="0.01" value={tarifaRegular} onChange={(event) => setTarifaRegular(event.target.value)} className="mt-2" />
              </label>
              <label className="block text-sm font-medium">
                Tarifa base (USD)
                <Input type="number" min="0" step="0.01" value={tarifaBase} onChange={(event) => setTarifaBase(event.target.value)} className="mt-2" />
              </label>
              <label className="block text-sm font-medium">
                Tarifa por hora (USD)
                <Input type="number" min="0" step="0.01" value={tarifaHora} onChange={(event) => setTarifaHora(event.target.value)} className="mt-2" />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">Tarifa de retorno = base + tarifa por hora × (tiempo de ida + tiempo de retorno).</p>
            {routeQuote && (
              <div className="grid gap-3 rounded-2xl border border-border p-4 sm:grid-cols-3">
                <Metric label="Ruta de ida" value={`${formatDistance(routeQuote.idaKm)} · ${formatDuration(routeQuote.idaMin)}`} />
                <Metric label="Ruta de retorno" value={`${formatDistance(routeQuote.retornoKm)} · ${formatDuration(routeQuote.retornoMin)}`} />
                <Metric label="Tarifa de retorno calculada" value={formatMoney(estimatedReturnFare ?? 0, "USD")} />
              </div>
            )}
            {publishError && <p role="alert" className="rounded-xl bg-amber/10 p-3 text-sm text-amber">{publishError}</p>}
            <Button className="w-full rounded-full sm:w-auto" disabled={publishing} onClick={() => void publishRoute()}>
              {publishing ? <LoaderCircle className="av-spin" /> : <Truck />}
              {publishing ? "Calculando y guardando…" : "Publicar disponibilidad en Supabase"}
            </Button>
          </Card>
        </div>
      )}
      {journey.proofs.length > 0 && (
        <section className="mt-6 border-t border-border pt-4">
          <h2 className="mb-3 font-semibold">Entregas confirmadas · Beta</h2>
          {journey.proofs.map((proof) => (
            <div key={proof.routeId} className="mb-3 text-sm">
              <p>
                {proof.routeId} · Recibida por {proof.receiver}
              </p>
              <p className="break-all text-muted-foreground">
                {proof.evidenceName} · QR leído · Firma simulada
              </p>
            </div>
          ))}
        </section>
      )}
    </Shell>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-2"
      />
    </label>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold">{value}</p>
    </div>
  );
}
