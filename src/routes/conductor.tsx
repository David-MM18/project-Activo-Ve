/**
 * Panel del transportista (/conductor). Solo para cuentas de tipo transportista.
 *
 * Pestañas:
 *  - Envíos asignados: ganancia por hora (90 % de la tarifa) y mapa de envíos.
 *  - Publicar ruta: tipo de transporte, hora de salida, origen y destino en el mapa
 *    (la dirección se llena sola), tarifa por hora. La capacidad del vehículo no se pide
 *    aquí: la toma el servidor del perfil (RPC publicar_ruta_transportista).
 *  - Mis rutas publicadas: horario, ruta y tarifa neta. Sin matrícula ni datos personales.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCheck, LoaderCircle, MapPin, Truck } from "lucide-react";
import { Card, Kpi, PageTitle, Pills, Shell } from "@/components/av/ui";
import { LocationPicker } from "@/components/av/LocationPicker";
import { Tracking } from "@/components/av/Tracking";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchCobros,
  fetchEnvios,
  fetchFletes,
  publicarRutaTransportista,
  type CobroRow,
  type FleteRow,
  type ShipmentRow,
} from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import {
  fetchRoute,
  formatDistance,
  formatDuration,
  mismoPunto,
  reverseGeocode,
  type LatLng,
} from "@/lib/routing";
import { cn } from "@/lib/utils";
import { RequiereSesion } from "@/components/av/Sesion";
import { PerfilCuenta } from "@/components/av/PerfilCuenta";
import { useSesion } from "@/lib/sesion";

/** El conductor recibe el 90 % de la tarifa publicada (comisión de la plataforma del 10 %). */
const DRIVER_SHARE = 0.9;

const tabs = ["Envíos asignados", "Publicar ruta", "Mis rutas publicadas", "Mi perfil"] as const;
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

  const [cobros, setCobros] = useState<CobroRow[]>([]);

  // Solo las rutas, envíos y cobros de esta cuenta (filtrados por perfil_id).
  useEffect(() => {
    if (!sesion) return;
    let cancelled = false;
    Promise.all([fetchFletes(true), fetchEnvios(), fetchCobros()])
      .then(([freightRows, shipmentRows, cobroRows]) => {
        if (cancelled) return;
        const mine = freightRows.filter((row) => row.perfil_id === sesion.perfilId);
        const mineIds = new Set(mine.map((row) => row.id));
        setFletes(mine);
        setShipments(shipmentRows.filter((row) => row.flete_id && mineIds.has(row.flete_id)));
        setCobros(cobroRows);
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
  }, [sesion?.perfilId]);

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
        <AssignedTab loading={loading} shipments={shipments} cobros={cobros} />
      )}
      {tab === "Publicar ruta" && (
        <PublishTab
          perfilId={sesion?.perfilId ?? ""}
          onPublished={() => {
            void fetchFletes(true).then(setFletes);
            setNotice("Ruta publicada. Las plantas ya pueden verla al buscar transporte.");
            setTab("Mis rutas publicadas");
          }}
        />
      )}
      {tab === "Mi perfil" && <PerfilCuenta />}
      {tab === "Mis rutas publicadas" && (
        <PublishedTab loading={loading} fletes={fletes} available={available.length} />
      )}
    </Shell>
  );
}

/**
 * Envíos asignados a esta cuenta con la ganancia de cada viaje.
 * La ganancia viene de la tabla cobros (tarifa menos la comisión del transportista),
 * así coincide con lo que la plataforma le paga.
 */
function AssignedTab({
  loading,
  shipments,
  cobros,
}: {
  loading: boolean;
  shipments: ShipmentRow[];
  cobros: CobroRow[];
}) {
  if (loading) return <LoadingCard />;
  if (shipments.length === 0) {
    return (
      <EmptyCard
        title="Aún no tienes envíos asignados"
        detail="Cuando una planta acepte un presupuesto y elija tu ruta, el envío aparecerá aquí con lo que ganarás."
      />
    );
  }
  const totalGanancia = shipments.reduce((total, shipment) => {
    const cobro = cobros.find((item) => item.envio_id === shipment.id);
    return total + (cobro?.neto_transportista_usd ?? 0);
  }, 0);

  return (
    <div className="space-y-6">
      <Card>
        <p className="text-sm font-semibold text-primary">Tus ganancias por envíos</p>
        <p className="mt-2 font-display text-3xl font-bold">{formatMoney(totalGanancia, "USD")}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          Monto neto: tarifa del viaje menos la comisión de la plataforma (10 %).
        </p>
      </Card>

      <section className="space-y-3">
        {shipments.map((shipment) => {
          const cobro = cobros.find((item) => item.envio_id === shipment.id);
          return (
            <Card key={shipment.id} className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {shipment.estado === "en_camino" ? "En camino" : shipment.estado}
                </p>
                <p className="mt-1 break-words font-semibold">
                  {shipment.origen_nombre} → {shipment.destino_nombre}
                </p>
                {shipment.duracion_minutos != null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDistance(shipment.distancia_km ?? 0)} ·{" "}
                    {formatDuration(shipment.duracion_minutos)}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Ganancia del viaje</p>
                <p className="font-display text-2xl font-bold text-mint">
                  {cobro ? formatMoney(cobro.neto_transportista_usd, "USD") : "Calculando…"}
                </p>
              </div>
            </Card>
          );
        })}
      </section>

      <Tracking
        role="transportista"
        fleteIds={shipments
          .map((shipment) => shipment.flete_id)
          .filter((id): id is string => Boolean(id))}
      />
    </div>
  );
}

function PublishTab({ perfilId, onPublished }: { perfilId: string; onPublished: () => void }) {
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
    if (mismoPunto(origen, destino))
      return setError("El origen y el destino son el mismo punto. Marca dos lugares distintos.");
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
    if (!origen || !destino || !quote) return setError("Calcula la ruta antes de publicarla.");
    if (!salida) return setError("Indica la hora en la que sales.");
    setBusy("publish");
    try {
      await publicarRutaTransportista({
        perfilId,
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
