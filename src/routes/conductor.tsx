import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCheck, LoaderCircle, MapPin, Truck } from "lucide-react";
import { Card, Kpi, PageTitle, Pills, Shell } from "@/components/av/ui";
import { LocationPicker } from "@/components/av/LocationPicker";
import { Tracking } from "@/components/av/Tracking";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchEnvios,
  fetchFletes,
  publicarRutaTransportista,
  type FleteRow,
  type ShipmentRow,
} from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import {
  fetchRoute,
  formatDistance,
  formatDuration,
  reverseGeocode,
  type LatLng,
} from "@/lib/routing";
import { cn } from "@/lib/utils";
import { RequiereSesion } from "@/components/av/Sesion";
import { useSesion } from "@/lib/sesion";

/** El conductor recibe el 90 % de la tarifa publicada (comisión de la plataforma del 10 %). */
const DRIVER_SHARE = 0.9;

const tabs = ["Envíos asignados", "Publicar ruta", "Mis rutas publicadas"] as const;
type Tab = (typeof tabs)[number];

const vehicleTypes = ["Furgón", "Plataforma", "Camión NPR", "Camioneta", "Refrigerado"];


export const Route = createFileRoute("/conductor")({
  head: () => ({
    meta: [
      { title: "Transportista · activo-ve" },
      {
        name: "description",
        content:
          "Publica tus rutas de retorno, define horario y tarifa, y gestiona los envíos asignados.",
      },
      { property: "og:title", content: "Transportista · activo-ve" },
      { property: "og:description", content: "Rutas de retorno y envíos asignados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Conductor,
});

function Conductor() {
  return (
    <RequiereSesion rol="transportista" titulo="Panel de transportista">
      <PanelConductor />
    </RequiereSesion>
  );
}

function PanelConductor() {
  const { sesion } = useSesion();
  const [tab, setTab] = useState<Tab>("Envíos asignados");
  const [fletes, setFletes] = useState<FleteRow[]>([]);
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchFletes(true), fetchEnvios()])
      .then(([freightRows, shipmentRows]) => {
        if (cancelled) return;
        setFletes(freightRows);
        setShipments(shipmentRows);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar la información.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const available = fletes.filter((flete) => flete.estado === "en_ruta");
  const activeShipments = shipments.filter((shipment) => shipment.estado === "en_camino");
  const firstAssigned = fletes.find((flete) => flete.estado === "reservado");
  const netPerHour = firstAssigned ? firstAssigned.tarifa_hora_usd * DRIVER_SHARE : null;

  return (
    <Shell>
      <PageTitle kicker="Transporte del corredor" title="Panel del transportista" />

      <div className="mb-7 grid gap-4 md:grid-cols-3">
        <Kpi
          label="Rutas publicadas"
          value={loading ? "…" : String(fletes.length)}
          hint="Visibles para las plantas"
          bar={fletes.length ? 60 : 0}
        />
        <Kpi
          label="Envíos en camino"
          value={loading ? "…" : String(activeShipments.length)}
          hint="Asignados a tus rutas"
          bar={activeShipments.length ? 55 : 0}
          tone="mint"
        />
        <Kpi
          label="Tarifa neta por hora"
          value={netPerHour != null ? formatMoney(netPerHour, "USD") : "—"}
          hint="Después de la comisión del 10 %"
          bar={netPerHour ? 70 : 0}
          tone="amber"
        />
      </div>

      <Pills options={tabs} value={tab} onChange={setTab} />

      {notice && (
        <p role="status" className="mb-5 text-sm text-mint">
          {notice}
        </p>
      )}
      {error && (
        <Card className="mb-5 border-amber/30">
          <p role="alert" className="text-sm text-amber">
            {error}
          </p>
        </Card>
      )}

      {tab === "Envíos asignados" && (
        <AssignedTab loading={loading} shipments={shipments} fletes={fletes} />
      )}
      {tab === "Publicar ruta" && (
        <PublishTab
          perfilId={sesion?.perfilId ?? ""}
          onPublished={(created) => {
            setFletes((current) => [created, ...current]);
            setNotice("Ruta publicada. Las plantas ya pueden verla al buscar transporte.");
            setTab("Mis rutas publicadas");
          }}
        />
      )}
      {tab === "Mis rutas publicadas" && (
        <PublishedTab loading={loading} fletes={fletes} available={available.length} />
      )}
    </Shell>
  );
}

function AssignedTab({
  loading,
  shipments,
  fletes,
}: {
  loading: boolean;
  shipments: ShipmentRow[];
  fletes: FleteRow[];
}) {
  if (loading) return <LoadingCard />;
  if (shipments.length === 0) {
    return (
      <EmptyCard
        title="Aún no tienes envíos asignados"
        detail="Cuando una planta acepte el presupuesto y elija tu ruta, el envío aparecerá aquí con el mapa de recorrido."
      />
    );
  }
  const current = shipments[0];
  const flete = fletes.find((item) => item.id === current?.flete_id);
  const hourly = flete ? flete.tarifa_hora_usd * DRIVER_SHARE : null;
  const tripEstimate =
    flete != null
      ? (flete.tarifa_base_usd +
          flete.tarifa_hora_usd * (flete.eta_horas + flete.eta_retorno_horas)) *
        DRIVER_SHARE
      : null;

  return (
    <div className="space-y-6">
      {flete && hourly != null && tripEstimate != null && (
        <Card>
          <p className="text-sm font-semibold text-primary">Tu ganancia en este viaje</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Metric label="Tarifa por hora" value={formatMoney(hourly, "USD")} />
            <Metric label="Ganancia estimada del viaje" value={formatMoney(tripEstimate, "USD")} />
            <Metric
              label="Tiempo estimado"
              value={formatDuration((flete.eta_horas + flete.eta_retorno_horas) * 60)}
            />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Recibes el 90 % de la tarifa publicada: la plataforma descuenta un 10 % de comisión.
          </p>
        </Card>
      )}
      <Tracking role="transportista" />
    </div>
  );
}

function PublishTab({
  perfilId,
  onPublished,
}: {
  perfilId: string;
  onPublished: () => void;
}) {
  const [empresa, setEmpresa] = useState("");
  const [tipo, setTipo] = useState(vehicleTypes[0]!);
  const [salida, setSalida] = useState(() => {
    const date = new Date();
    date.setHours(date.getHours() + 2, 0, 0, 0);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [origen, setOrigen] = useState<LatLng | null>(null);
  const [destino, setDestino] = useState<LatLng | null>(null);
  const [origenDir, setOrigenDir] = useState("");
  const [destinoDir, setDestinoDir] = useState("");
  const [tarifaHora, setTarifaHora] = useState("");
  const [quote, setQuote] = useState<{
    idaKm: number;
    idaMin: number;
    retornoKm: number;
    retornoMin: number;
    tarifaHora: number;
    tarifaRetorno: number;
  } | null>(null);
  const [busy, setBusy] = useState<"calc" | "publish" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!origen) return;
    let cancelled = false;
    reverseGeocode(origen).then((text) => {
      if (!cancelled) setOrigenDir(text ?? `${origen.lat.toFixed(5)}, ${origen.lng.toFixed(5)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [origen?.lat, origen?.lng]);

  useEffect(() => {
    if (!destino) return;
    let cancelled = false;
    reverseGeocode(destino).then((text) => {
      if (!cancelled) setDestinoDir(text ?? `${destino.lat.toFixed(5)}, ${destino.lng.toFixed(5)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [destino?.lat, destino?.lng]);


  async function calculate() {
    setError("");
    setQuote(null);
    if (!origen || !destino) return setError("Marca el origen y el destino en los mapas.");
    if (Number(tarifaHora) <= 0) return setError("Indica una tarifa por hora mayor que cero.");
    setBusy("calc");
    try {
      const [ida, retorno] = await Promise.all([
        fetchRoute([origen, destino]),
        fetchRoute([destino, origen]),
      ]);
      if (!ida || !retorno)
        throw new Error("No se pudo calcular la ruta. Revisa tu conexión e intenta otra vez.");
      const horas = (ida.durationMin + retorno.durationMin) / 60;
      setQuote({
        idaKm: ida.distanceKm,
        idaMin: ida.durationMin,
        retornoKm: retorno.distanceKm,
        retornoMin: retorno.durationMin,
        tarifaHora: Number(tarifaHora),
        tarifaRetorno: Number(tarifaHora) * horas,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo calcular la ruta.");
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setError("");
    if (!empresa.trim()) return setError("Indica el nombre de tu empresa.");
    if (!origen || !destino || !quote) return setError("Calcula la ruta antes de publicarla.");
    if (!salida) return setError("Indica la hora en la que sales.");
    setBusy("publish");
    try {
      await publicarRutaTransportista({
        perfilId,
        empresa,
        tipoUnidad: tipo,
        origenNombre: origenDir || `${origen.lat.toFixed(5)}, ${origen.lng.toFixed(5)}`,
        destinoNombre: destinoDir || `${destino.lat.toFixed(5)}, ${destino.lng.toFixed(5)}`,
        origen,
        destino,
        salida,
        tarifaHoraUsd: quote.tarifaHora,
        etaIdaHoras: quote.idaMin / 60,
        etaRetornoHoras: quote.retornoMin / 60,
      });
      onPublished();
      setEmpresa("");
      setOrigen(null);
      setDestino(null);
      setQuote(null);
      setTarifaHora("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo publicar la ruta.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Publica tu ruta de retorno</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Marca dónde sales y hacia dónde vas. La dirección se completa sola desde el mapa.
        </p>
      </div>

      <Card className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-medium">
            Empresa transportista
            <Input
              value={empresa}
              onChange={(e) => setEmpresa(e.target.value)}
              placeholder="Nombre de tu empresa"
              className="mt-2"
            />
          </label>
          <label className="block text-sm font-medium">
            Tipo de transporte
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
            >
              {vehicleTypes.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Hora de salida disponible
            <Input
              type="datetime-local"
              value={salida}
              onChange={(e) => setSalida(e.target.value)}
              className="mt-2"
            />
          </label>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-primary" />
              Origen
            </h3>
            <LocationPicker point={origen} onChange={setOrigen} />
            <p className="text-sm">{origenDir || "Toca el mapa para elegir el punto de salida."}</p>
          </section>
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-mint" />
              Destino
            </h3>
            <LocationPicker point={destino} onChange={setDestino} />
            <p className="text-sm">
              {destinoDir || "Toca el mapa para elegir el punto de llegada."}
            </p>
          </section>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Tarifa por hora que cobras (USD)
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={tarifaHora}
              onChange={(e) => setTarifaHora(e.target.value)}
              className="mt-2"
            />
          </label>
          <div className="rounded-2xl bg-muted p-4 text-sm">
            <p className="font-semibold">Recibes el 90 % de tu tarifa</p>
            <p className="mt-1 text-xs text-muted-foreground">
              La plataforma descuenta un 10 % de comisión. Las plantas ven el precio final, no tus
              datos.
            </p>
          </div>
        </div>

        {quote && (
          <div className="grid gap-3 rounded-2xl border border-border p-4 sm:grid-cols-3">
            <Metric
              label="Ida"
              value={`${formatDistance(quote.idaKm)} · ${formatDuration(quote.idaMin)}`}
            />
            <Metric
              label="Retorno"
              value={`${formatDistance(quote.retornoKm)} · ${formatDuration(quote.retornoMin)}`}
            />
            <Metric
              label="Recibes por hora"
              value={`${formatMoney(quote.tarifaHora * DRIVER_SHARE, "USD")} (10 % menos)`}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-amber/10 p-3 text-sm text-amber">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            variant="outline"
            className="rounded-full"
            disabled={busy !== null}
            onClick={() => void calculate()}
          >
            {busy === "calc" ? <LoaderCircle className="av-spin" /> : <Truck />}
            Calcular ruta y tarifa
          </Button>
          <Button
            className="rounded-full"
            disabled={busy !== null || !quote}
            onClick={() => void publish()}
          >
            {busy === "publish" ? <LoaderCircle className="av-spin" /> : <CheckCheck />}
            Publicar ruta
          </Button>
        </div>
      </Card>
    </div>
  );
}

function PublishedTab({
  loading,
  fletes,
  available,
}: {
  loading: boolean;
  fletes: FleteRow[];
  available: number;
}) {
  if (loading) return <LoadingCard />;
  if (fletes.length === 0) {
    return (
      <EmptyCard
        title="Todavía no publicas rutas"
        detail="Publica tu horario y ruta de retorno para que las plantas te encuentren."
      />
    );
  }
  return (
    <section className="space-y-4">
      <p className="text-sm text-muted-foreground">{available} ruta(s) disponibles para asignar.</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {fletes.map((flete) => (
          <Card key={flete.id} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{flete.tipo_unidad}</p>
                <h3 className="mt-1 font-display text-lg font-bold">{flete.empresa_transporte}</h3>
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
                    ? "Asignada"
                    : "Completada"}
              </span>
            </div>
            <div className="rounded-xl bg-muted p-3 text-sm">
              <p className="break-words">{flete.origen_nombre ?? flete.ruta_corredor}</p>
              <p className="my-1 text-xs text-muted-foreground">hacia</p>
              <p className="break-words">{flete.destino_nombre ?? ""}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Metric
                label="Hora de salida"
                value={
                  flete.salida_estimada
                    ? new Date(flete.salida_estimada).toLocaleString("es-VE", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "Por confirmar"
                }
              />
              <Metric
                label="Recibes por hora"
                value={formatMoney(flete.tarifa_hora_usd * DRIVER_SHARE, "USD")}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Tarifa neta después de la comisión del 10 %.
            </p>
          </Card>
        ))}
      </div>
    </section>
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

function LoadingCard() {
  return (
    <Card className="flex items-center gap-3 text-sm text-muted-foreground">
      <LoaderCircle className="av-spin h-5 w-5 text-primary" />
      Cargando información…
    </Card>
  );
}

function EmptyCard({ title, detail }: { title: string; detail: string }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-5 py-10 text-center">
      <Truck className="h-8 w-8 text-muted-foreground" />
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <p className="max-w-md text-sm text-muted-foreground">{detail}</p>
    </Card>
  );
}
