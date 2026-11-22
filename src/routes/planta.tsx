/**
 * Panel de la planta (/planta). Solo para cuentas de tipo comprador (RequiereSesion).
 *
 * Pestañas:
 *  - Órdenes: órdenes de la planta desde v_ordenes_operativas, con taller, transporte y técnico.
 *  - Solicitudes: chats y presupuestos; desglose de IVA y pago (CobroResumen); aceptar envío.
 *  - Seguimiento: mapa de envíos (Tracking).
 *  - Nueva solicitud: describe la falla, marca la entrega en el mapa y busca proveedores
 *    (buscarProveedoresIA). Solo al pedir presupuesto se crea la orden en la base.
 *
 * Al aceptar un presupuesto se elige el transporte más cercano al proveedor con menor
 * tarifa por hora (elegirTransporte) y se crea el envío con su ruta calculada.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, LoaderCircle, MapPin, PackageSearch, RefreshCw, Star } from "lucide-react";
import { ActionZone, Card, Kpi, PageTitle, Pills, Shell } from "@/components/av/ui";
import { ChatModal } from "@/components/av/ChatModal";
import { LocationPicker } from "@/components/av/LocationPicker";
import { ProviderResults, type QuoteRequestCreated } from "@/components/av/ProviderResults";
import { Tracking } from "@/components/av/Tracking";
import { Button } from "@/components/ui/button";
import {
  aceptarPresupuestoYCrearEnvio,
  buscarProveedoresIA,
  crearSolicitudPresupuesto,
  fetchFletes,
  fetchOrdenesOperativas,
  fetchPlantaDeSesion,
  fetchSolicitudesCotizacion,
  isSupabaseConfigured,
  type FleteRow,
  type OrdenOperativa,
  type PlantaRow,
  type ResultadoBusqueda,
  type SolicitudCotizacion,
} from "@/lib/api";
import { RequiereSesion } from "@/components/av/Sesion";
import { PerfilCuenta } from "@/components/av/PerfilCuenta";
import {
  fetchFavoritos,
  marcarFavorito,
  type FavoritoRow,
  elegirInstalacion,
  prepararPago,
  fetchCobros,
  fetchConfiguracionCobros,
  pagarCobro,
  type CobroRow,
} from "@/lib/api";
import { useSesion } from "@/lib/sesion";
import type { Provider } from "@/lib/data";
import { formatMoney } from "@/lib/currency";
import {
  fetchRoute,
  formatDistance,
  formatDuration,
  mismoPunto,
  reverseGeocode,
} from "@/lib/routing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/planta")({
  head: () => ({
    meta: [
      { title: "Planta · activo-ve" },
      {
        name: "description",
        content:
          "Solicita disponibilidad y presupuesto, conversa con proveedores y da seguimiento a envíos.",
      },
      { property: "og:title", content: "Planta · activo-ve" },
      {
        property: "og:description",
        content: "Órdenes, solicitudes y seguimiento de envíos de tu planta.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Planta,
});

const tabs = [
  "Órdenes",
  "Solicitudes",
  "Seguimiento",
  "Nueva solicitud",
  "Favoritos",
  "Mi perfil",
] as const;
type PlantTab = (typeof tabs)[number];

function Planta() {
  return (
    <RequiereSesion rol="comprador" titulo="Panel de planta">
      <PanelPlanta />
    </RequiereSesion>
  );
}

function PanelPlanta() {
  const { sesion } = useSesion();
  const [tab, setTab] = useState<PlantTab>("Órdenes");
  const [orders, setOrders] = useState<OrdenOperativa[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    if (!isSupabaseConfigured) {
      setOrders([]);
      setLoading(false);
      setLoadError(
        "No hay conexión con la plataforma. Revisa la configuración e intenta de nuevo.",
      );
      return;
    }
    fetchOrdenesOperativas()
      .then((rows) => {
        if (!cancelled) setOrders(rows);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLoadError(
            error instanceof Error ? error.message : "No se pudieron cargar las órdenes.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const openOrders = orders.filter((order) => order.estado !== "completada").length;
  const inTransit = orders.filter(
    (order) => order.flete_codigo && order.estado === "en_proceso",
  ).length;

  function refreshOrders(nextTab?: PlantTab) {
    setReload((value) => value + 1);
    if (nextTab) setTab(nextTab);
  }

  return (
    <Shell>
      <PageTitle kicker="Alimentos del Centro · Zona Industrial Valencia" title="Panel de planta" />

      <div className="mb-7 grid gap-4 md:grid-cols-3">
        <Kpi
          label="Órdenes abiertas"
          value={loading ? "…" : String(openOrders)}
          hint="Órdenes registradas en tu planta"
          bar={openOrders ? 65 : 0}
        />
        <Kpi
          label="Solicitudes en curso"
          value={
            loading ? "…" : String(orders.filter((order) => order.estado === "en_proceso").length)
          }
          hint="Relacionadas con taller y transporte"
          bar={45}
          tone="mint"
        />
        <Kpi
          label="Envíos asignados"
          value={loading ? "…" : String(inTransit)}
          hint="Seguimiento en la pestaña Envíos"
          bar={inTransit ? 55 : 0}
          tone="amber"
        />
      </div>

      <Pills options={tabs} value={tab} onChange={setTab} />

      {tab === "Mi perfil" && <PerfilCuenta />}
      {tab === "Favoritos" && <FavoritosPlanta />}
      {tab === "Nueva solicitud" && (
        <NuevaSolicitud
          onCreated={() => refreshOrders("Solicitudes")}
          perfilId={sesion?.perfilId ?? ""}
        />
      )}
      {tab === "Órdenes" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold">Órdenes de tu planta</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Los datos y proveedores vienen de la base de datos.
              </p>
            </div>
            <Button variant="outline" onClick={() => refreshOrders()} disabled={loading}>
              {loading ? <LoaderCircle className="av-spin" /> : <RefreshCw />}
              Actualizar
            </Button>
          </div>
          {loadError ? (
            <ErrorCard message={loadError} />
          ) : loading ? (
            <LoadingCard label="Cargando órdenes…" />
          ) : orders.length === 0 ? (
            <EmptyState
              title="Todavía no hay órdenes"
              detail="Crea una solicitud para consultar el inventario y los talleres disponibles."
              onAction={() => setTab("Nueva solicitud")}
            />
          ) : (
            <OrdenesOperativas rows={orders} />
          )}
        </section>
      )}
      {tab === "Solicitudes" && <SolicitudesPlanta onShipmentCreated={() => refreshOrders()} />}
      {tab === "Seguimiento" && <Tracking role="comprador" />}
    </Shell>
  );
}

function NuevaSolicitud({ onCreated, perfilId }: { onCreated: () => void; perfilId: string }) {
  const [plant, setPlant] = useState<PlantaRow | null>(null);
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState("express");
  const [severity, setSeverity] = useState("critica");
  const [deadline, setDeadline] = useState("18");
  const [address, setAddress] = useState("");
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!point) return;
    let cancelled = false;
    reverseGeocode(point).then((text) => {
      if (!cancelled && text) setAddress(text);
    });
    return () => {
      cancelled = true;
    };
  }, [point?.lat, point?.lng]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [analysis, setAnalysis] = useState<ResultadoBusqueda | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchPlantaDeSesion(perfilId)
      .then((row) => {
        if (cancelled || !row) return;
        setPlant(row);
        setAddress(row.direccion);
        if (row.latitud != null && row.longitud != null) {
          setPoint({ lat: row.latitud, lng: row.longitud });
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar la planta.");
      });
    return () => {
      cancelled = true;
    };
  }, [perfilId]);

  async function search() {
    if (!description.trim()) {
      setError("Describe el repuesto o la falla para buscar proveedores.");
      return;
    }
    setLoading(true);
    setError("");
    setProviders([]);
    setAnalysis(null);
    setSearched(false);
    try {
      const lat = point?.lat ?? plant?.latitud ?? null;
      const lng = point?.lng ?? plant?.longitud ?? null;
      if (lat == null || lng == null) {
        throw new Error("Marca la ubicación de entrega en el mapa para calcular la cercanía.");
      }
      const result = await buscarProveedoresIA(description.trim(), { latitud: lat, longitud: lng });
      setAnalysis(result);
      setProviders(result.proveedores);
      setSearched(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo realizar la búsqueda.");
    } finally {
      setLoading(false);
    }
  }

  async function requestQuote(provider: Provider): Promise<QuoteRequestCreated> {
    if (!plant) throw new Error("No encontramos el perfil de la planta.");
    if (!point)
      throw new Error("Marca la ubicación de entrega en el mapa antes de enviar la solicitud.");
    const created = await crearSolicitudPresupuesto({
      plantaId: plant.id,
      tallerId: provider.tallerId,
      inventarioId: provider.inventarioId ?? null,
      descripcion: description,
      tipoProveedor: provider.kind === "express" ? "stock" : "fabricacion",
      urgencia: urgency,
      severidad: severity,
      plazoMaximoHoras: Number(deadline) || 48,
      plantaLatitud: point.lat,
      plantaLongitud: point.lng,
      ubicacionPlanta: address || plant.direccion,
    });
    onCreated();
    return {
      solicitudId: created.solicitud_id,
      orderCode: created.codigo_orden,
      sellerName: created.taller_nombre,
      avisoEstado: created.aviso_estado,
    };
  }

  const urgencyChoices: { value: string; label: string }[] = [
    { value: "express", label: "Lo antes posible" },
    { value: "tiempo", label: "Según plazo" },
    { value: "disponibilidad", label: "Priorizar stock" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Nueva solicitud de repuesto</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Describe lo que necesitas. Revisaremos el inventario y la capacidad de fabricación
          registrados en la plataforma.
        </p>
      </div>

      <Card className="space-y-6">
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Repuesto o falla
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Ej. eje sinfín para reductor, acero AISI 4140…"
                rows={4}
                className="mt-2 w-full resize-y rounded-2xl border border-input bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                Prioridad
                <select
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                >
                  <option value="critica">Crítica</option>
                  <option value="alta">Alta</option>
                  <option value="media">Normal</option>
                </select>
              </label>
              <label className="block text-sm">
                Tiempo máximo
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={deadline}
                    onChange={(event) => setDeadline(event.target.value)}
                    className="w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2.5"
                  />
                  <span className="text-muted-foreground">horas</span>
                </div>
              </label>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Urgencia</p>
              <div className="flex flex-wrap gap-2">
                {urgencyChoices.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={urgency === value}
                    onClick={() => setUrgency(value)}
                    className={cn(
                      "rounded-full border px-4 py-2 text-sm",
                      urgency === value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Dirección de entrega
              <input
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Ciudad, zona, calle o referencia"
                className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
              />
            </label>
            <div>
              <p className="mb-2 text-sm font-medium">Ubicación en el mapa</p>
              <p className="mb-2 text-xs text-muted-foreground">
                Toca o arrastra el marcador hasta el punto exacto de entrega.
              </p>
              <LocationPicker point={point} onChange={setPoint} />
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-amber/30 bg-amber/10 p-3 text-sm text-amber"
          >
            {error}
          </p>
        )}
        <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            La búsqueda no guarda una orden. La orden se crea al solicitar chat y presupuesto a un
            proveedor.
          </p>
          <Button
            type="button"
            size="lg"
            className="rounded-full"
            disabled={loading || !isSupabaseConfigured}
            onClick={() => void search()}
          >
            {loading ? <LoaderCircle className="av-spin" /> : <PackageSearch />}
            {loading ? "Analizando inventario…" : "Buscar proveedores"}
          </Button>
        </div>
      </Card>

      {loading && <LoadingCard label="Analizando la solicitud y consultando proveedores…" />}
      {analysis && (
        <Card className="space-y-3 border-primary/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Qué se busca</p>
            <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
              {analysis.origen === "gemini" ? "Análisis con IA" : "Búsqueda por palabras clave"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Tipo:{" "}
            {analysis.criterios.tipo === "stock"
              ? "en inventario"
              : analysis.criterios.tipo === "fabricacion"
                ? "fabricación"
                : "inventario o fabricación"}
            {analysis.criterios.palabras_clave.length > 0 &&
              ` · Palabras clave: ${analysis.criterios.palabras_clave.join(", ")}`}
          </p>
          {analysis.mejor && analysis.proveedores[analysis.mejor.indice] && (
            <div className="rounded-2xl bg-primary/10 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Mejor opción: {analysis.proveedores[analysis.mejor.indice]?.name}
              </p>
              <p className="mt-1 text-sm">{analysis.mejor.razon}</p>
            </div>
          )}
        </Card>
      )}

      {searched && providers.length > 0 && (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold">Proveedores disponibles</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {providers.length} proveedores ordenados por relevancia, cercanía y precio.
            </p>
          </div>
          <ProviderResults providers={providers} onRequest={requestQuote} />
        </div>
      )}
      {searched && providers.length === 0 && (
        <EmptyState
          title="No encontramos proveedores para esta consulta"
          detail={
            analysis?.mensaje ??
            "Prueba describir la pieza, el material o el proceso de fabricación con más detalle."
          }
        />
      )}
    </div>
  );
}

function OrdenesOperativas({ rows }: { rows: OrdenOperativa[] }) {
  const [selectedId, setSelectedId] = useState(rows[0]?.id ?? "");
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  if (!selected) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
      <div className="space-y-3">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setSelectedId(row.id)}
            className={cn(
              "w-full rounded-2xl border border-border bg-card p-4 text-left transition",
              selected.id === row.id && "border-primary ring-1 ring-primary",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{row.codigo_orden}</span>
              <StatusBadge status={row.estado} />
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-semibold">{row.descripcion_falla}</p>
            <p className="mt-2 text-xs text-muted-foreground">{row.planta_nombre}</p>
          </button>
        ))}
      </div>

      <div className="min-w-0 space-y-5">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{selected.codigo_orden}</p>
              <h3 className="mt-1 font-display text-xl font-bold">{selected.planta_nombre}</h3>
            </div>
            <StatusBadge status={selected.estado} />
          </div>
          <p className="mt-4 break-words text-sm leading-relaxed text-muted-foreground">
            {selected.descripcion_falla}
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Metric label="Entrega" value={selected.ubicacion_planta} />
            <Metric
              label="Prioridad"
              value={
                selected.severidad === "critica"
                  ? "Crítica"
                  : selected.severidad === "alta"
                    ? "Alta"
                    : "Normal"
              }
            />
            <Metric label="Plazo máximo" value={`${selected.plazo_maximo_hrs} h`} />
          </div>
        </Card>
        <div className="grid gap-4 md:grid-cols-3">
          <Relation
            title="Proveedor"
            value={selected.taller_nombre ?? "Pendiente de aceptación"}
            detail={selected.taller_zona ?? "La planta aún no aceptó un presupuesto."}
          />
          <Relation
            title="Transporte"
            value={selected.flete_codigo ?? "Pendiente"}
            detail={selected.flete_ruta ?? "Se asigna al aceptar presupuesto e iniciar envío."}
          />
          <Relation
            title="Técnico"
            value={selected.tecnico_nombre ?? "No asignado"}
            detail={selected.tecnico_especialidad ?? "Sin técnico asignado"}
          />
        </div>
        {selected.tiempo_total_ciclo_hrs != null && (
          <Card>
            <h3 className="font-semibold">Resumen del servicio</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Metric label="Duración estimada" value={`${selected.tiempo_total_ciclo_hrs} h`} />
              <Metric
                label="Costo logístico"
                value={formatMoney(selected.costo_logistica_usd ?? 0, "USD")}
              />
              <Metric
                label="Fabricación"
                value={formatMoney(selected.costo_fabricacion_usd ?? 0, "USD")}
              />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

/**
 * Desglose de IVA y pago. Antes de aceptar muestra el estimado; después,
 * el cobro real que se genera al iniciar el envío (tabla cobros).
 */
function CobroResumen({
  request,
  cobro,
  ivaPct,
  recargoPct,
  onPaid,
}: {
  request: SolicitudCotizacion;
  cobro: CobroRow | null;
  ivaPct: number | null;
  recargoPct: number | null;
  onPaid: () => void;
}) {
  const [paying, setPaying] = useState(false);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  if (request.precio_ofertado_usd == null) return null;

  // Incluir o no la instalación ofrecida por el taller (antes de aceptar).
  async function toggleInstalacion(incluir: boolean) {
    setChanging(true);
    setError("");
    try {
      await elegirInstalacion(request.id, incluir);
      onPaid();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cambiar la instalación.");
    } finally {
      setChanging(false);
    }
  }

  const oferta =
    request.instalacion_ofrecida && request.estado === "presupuesto_enviado" ? (
      <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={request.instalacion_solicitada}
          disabled={changing}
          onChange={(event) => void toggleInstalacion(event.target.checked)}
        />
        <span>
          Incluir instalación con <strong>{request.contratista_nombre}</strong>
          {request.contratista_especialidad
            ? ` (${request.contratista_especialidad})`
            : ""} por {formatMoney(request.precio_instalacion_usd ?? 0, "USD")}
          {recargoPct != null && (
            <span className="block text-xs text-muted-foreground">
              La plataforma suma un recargo del {recargoPct} % sobre el precio del producto.
            </span>
          )}
        </span>
      </label>
    ) : null;

  if (!cobro) {
    if (ivaPct == null) return <div className="space-y-3">{oferta}</div>;
    const instalacion = request.instalacion_solicitada ? (request.precio_instalacion_usd ?? 0) : 0;
    // El recargo de la plataforma es sobre el precio del producto.
    const recargo = request.instalacion_solicitada
      ? request.precio_ofertado_usd * ((recargoPct ?? 0) / 100)
      : 0;
    const subtotal = request.precio_ofertado_usd + instalacion + recargo;
    const total = subtotal * (1 + ivaPct / 100);
    return (
      <div className="space-y-3">
        {oferta}
        <p className="rounded-xl bg-muted p-3 text-sm">
          Total a pagar: {formatMoney(subtotal, "USD")} + IVA {ivaPct} % ={" "}
          <strong>{formatMoney(total, "USD")}</strong>
          <span className="block text-xs text-muted-foreground">
            Incluye el costo de envío, que se calcula con el transporte al pagar.
          </span>
        </p>
        <Button
          size="sm"
          className="w-full rounded-full"
          disabled={paying}
          onClick={() => void payFirst()}
        >
          {paying && <LoaderCircle className="av-spin" />}
          Pagar {formatMoney(total, "USD")} para habilitar el envío
        </Button>
        {error && (
          <p role="alert" className="text-xs text-amber">
            {error}
          </p>
        )}
      </div>
    );
  }

  // Sin cobro todavía: se genera con el total y se paga antes de iniciar el envío.
  async function payFirst() {
    setPaying(true);
    setError("");
    try {
      const preparado = await prepararPago(request.id);
      await pagarCobro(preparado.cobro_id);
      onPaid();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar el pago.");
    } finally {
      setPaying(false);
    }
  }

  async function pay() {
    setPaying(true);
    setError("");
    try {
      await pagarCobro(cobro!.id);
      onPaid();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar el pago.");
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl bg-muted p-4 text-sm">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Repuesto</span>
        <span>{formatMoney(request.precio_ofertado_usd, "USD")}</span>
      </div>
      {cobro.instalacion_usd > 0 && (
        <>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Instalación con contratista</span>
            <span>{formatMoney(cobro.instalacion_usd, "USD")}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Recargo de la plataforma</span>
            <span>{formatMoney(cobro.recargo_instalacion_usd, "USD")}</span>
          </div>
        </>
      )}
      <div className="flex justify-between">
        <span className="text-muted-foreground">Costo de envío</span>
        <span>{formatMoney(cobro.costo_envio_usd, "USD")}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">IVA {cobro.iva_pct} %</span>
        <span>{formatMoney(cobro.iva_usd, "USD")}</span>
      </div>
      <div className="flex justify-between font-semibold">
        <span>Total a pagar</span>
        <span>{formatMoney(cobro.total_pagar_usd, "USD")}</span>
      </div>
      {cobro.estado === "pagado" ? (
        <p className="font-semibold text-mint">Pagado en la plataforma</p>
      ) : (
        <Button
          size="sm"
          className="w-full rounded-full"
          disabled={paying}
          onClick={() => void pay()}
        >
          {paying && <LoaderCircle className="av-spin" />}
          Pagar {formatMoney(cobro.total_pagar_usd, "USD")} en la plataforma
        </Button>
      )}
      {error && (
        <p role="alert" className="text-xs text-amber">
          {error}
        </p>
      )}
    </div>
  );
}

/** Proveedores guardados como favoritos después de un pedido aceptado. */
function FavoritosPlanta() {
  const { sesion } = useSesion();
  const [favoritos, setFavoritos] = useState<FavoritoRow[]>([]);
  const [plantaId, setPlantaId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    if (!sesion) return;
    setLoading(true);
    setError("");
    try {
      const planta = await fetchPlantaDeSesion(sesion.perfilId);
      setPlantaId(planta?.id ?? null);
      setFavoritos(planta ? await fetchFavoritos(planta.id) : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar los favoritos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargar();
    // cargar depende de la cuenta activa; se vuelve a leer al cambiar de sesión.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion?.perfilId]);

  async function quitar(tallerId: string) {
    if (!plantaId) return;
    try {
      await marcarFavorito(plantaId, tallerId, false);
      await cargar();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo quitar el favorito.");
    }
  }

  if (loading) return <LoadingCard label="Cargando favoritos…" />;
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold">Proveedores favoritos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Talleres con los que ya tienes un pedido aceptado y que guardaste para volver a pedirles.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
      {favoritos.length === 0 ? (
        <Card className="py-10 text-center">
          <Star className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">Todavía no tienes favoritos</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando un pedido esté aceptado, en Solicitudes podrás guardar al taller como favorito.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {favoritos.map((item) => (
            <Card key={item.taller_id} className="space-y-3">
              <div>
                <p className="text-xs text-muted-foreground">
                  Guardado el {new Date(item.creado_en).toLocaleDateString("es-VE")}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold">
                  {item.taller?.nombre ?? "Taller"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.taller?.zona_industrial ?? "Zona no indicada"}
                </p>
              </div>
              <p className="text-sm">
                <span className="text-muted-foreground">Procesos: </span>
                {item.taller?.procesos?.join(", ") || "No indicados"}
              </p>
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => void quitar(item.taller_id)}
              >
                <Star className="h-4 w-4 fill-current" />
                Quitar de favoritos
              </Button>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function SolicitudesPlanta({ onShipmentCreated }: { onShipmentCreated: () => void }) {
  const [requests, setRequests] = useState<SolicitudCotizacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [cobros, setCobros] = useState<CobroRow[]>([]);
  const [iva, setIva] = useState<number | null>(null);
  const [recargo, setRecargo] = useState<number | null>(null);
  const { sesion } = useSesion();
  const [plantaId, setPlantaId] = useState<string | null>(null);
  const [favoritos, setFavoritos] = useState<Set<string>>(new Set());

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [rows, cobroRows, config] = await Promise.all([
        fetchSolicitudesCotizacion(),
        fetchCobros(),
        fetchConfiguracionCobros(),
      ]);
      setRequests(rows);
      setCobros(cobroRows);
      setIva(config["iva_pct"] ?? null);
      setRecargo(config["recargo_instalacion_pct"] ?? null);
      if (sesion) {
        const planta = await fetchPlantaDeSesion(sesion.perfilId);
        setPlantaId(planta?.id ?? null);
        if (planta) {
          const guardados = await fetchFavoritos(planta.id);
          setFavoritos(new Set(guardados.map((item) => item.taller_id)));
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar las solicitudes.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void reload();
    // Se vuelve a cargar cuando la sesión está lista (y así se conoce la planta).
  }, [sesion?.perfilId]);

  async function alternarFavorito(request: SolicitudCotizacion) {
    if (!plantaId) return;
    const guardar = !favoritos.has(request.taller_id);
    setError("");
    try {
      await marcarFavorito(plantaId, request.taller_id, guardar);
      setFavoritos((actual) => {
        const siguiente = new Set(actual);
        if (guardar) siguiente.add(request.taller_id);
        else siguiente.delete(request.taller_id);
        return siguiente;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cambiar el favorito.");
    }
  }

  async function accept(request: SolicitudCotizacion) {
    const originLat = request.taller?.latitud;
    const originLng = request.taller?.longitud;
    const destinationLat = request.orden?.planta_latitud;
    const destinationLng = request.orden?.planta_longitud;
    if (
      originLat == null ||
      originLng == null ||
      destinationLat == null ||
      destinationLng == null
    ) {
      setError(
        "Faltan coordenadas del proveedor o de la planta. Revisa las ubicaciones registradas.",
      );
      return;
    }
    if (
      mismoPunto({ lat: originLat, lng: originLng }, { lat: destinationLat, lng: destinationLng })
    ) {
      setError("El origen y el destino del envío son el mismo punto. Revisa las ubicaciones.");
      return;
    }
    setWorkingId(request.id);
    setError("");
    try {
      const [route, fletes] = await Promise.all([
        fetchRoute([
          { lat: originLat, lng: originLng },
          { lat: destinationLat, lng: destinationLng },
        ]),
        fetchFletes(),
      ]);
      if (!route)
        throw new Error("El servicio gratuito de rutas no respondió. Intenta nuevamente.");
      // El transporte es el mismo con el que se calculó el pago; si no hay cobro, se elige ahora.
      const cobroDelPedido = cobros.find((item) => item.solicitud_id === request.id);
      const fleteId =
        cobroDelPedido?.flete_id ?? elegirTransporte(fletes, originLat, originLng)?.id;
      if (!fleteId) throw new Error("No hay rutas de transporte disponibles para este envío.");
      await aceptarPresupuestoYCrearEnvio({
        solicitudId: request.id,
        fleteId,
        ruta: route.geometry,
        distanciaKm: route.distanceKm,
        duracionMinutos: route.durationMin,
      });
      await reload();
      onShipmentCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar el envío.");
    } finally {
      setWorkingId(null);
    }
  }

  if (loading) return <LoadingCard label="Cargando solicitudes…" />;
  if (error && requests.length === 0) return <ErrorCard message={error} />;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Chats y presupuestos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada solicitud está vinculada con la orden y el vendedor.
          </p>
        </div>
        <Button variant="outline" onClick={() => void reload()}>
          <RefreshCw />
          Actualizar
        </Button>
      </div>
      {error && <ErrorCard message={error} />}
      {requests.length === 0 ? (
        <EmptyState
          title="No hay solicitudes todavía"
          detail="Busca un proveedor y solicita el chat y presupuesto."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {requests.map((request) => (
            <Card key={request.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {request.orden?.codigo_orden ?? "Orden"} ·{" "}
                    {request.taller?.nombre ?? "Proveedor"}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold">
                    {request.producto_solicitado}
                  </h3>
                </div>
                <StatusBadge status={request.estado} />
              </div>
              {request.precio_ofertado_usd != null && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Metric
                    label="Presupuesto"
                    value={formatMoney(request.precio_ofertado_usd, "USD")}
                  />
                  <Metric label="Plazo ofrecido" value={`${request.plazo_ofertado_hrs ?? "—"} h`} />
                </div>
              )}
              <CobroResumen
                request={request}
                cobro={cobros.find((item) => item.solicitud_id === request.id) ?? null}
                ivaPct={iva}
                recargoPct={recargo}
                onPaid={() => void reload()}
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <ChatModal
                  requestId={request.id}
                  seller={request.taller?.nombre ?? "Proveedor"}
                  title={`Chat · ${request.orden?.codigo_orden ?? "Solicitud"}`}
                  role="planta"
                />
                {request.estado === "aceptada" && plantaId && (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => void alternarFavorito(request)}
                  >
                    <Star
                      className={cn("h-4 w-4", favoritos.has(request.taller_id) && "fill-current")}
                    />
                    {favoritos.has(request.taller_id)
                      ? "Quitar de favoritos"
                      : "Guardar como favorito"}
                  </Button>
                )}
                {request.estado === "presupuesto_enviado" && (
                  <Button
                    disabled={
                      workingId === request.id ||
                      cobros.find((item) => item.solicitud_id === request.id)?.estado !== "pagado"
                    }
                    onClick={() => void accept(request)}
                  >
                    {workingId === request.id ? (
                      <LoaderCircle className="av-spin" />
                    ) : (
                      <ArrowRight />
                    )}
                    {cobros.find((item) => item.solicitud_id === request.id)?.estado === "pagado"
                      ? "Aceptar e iniciar envío"
                      : "Paga primero para iniciar el envío"}
                  </Button>
                )}
                {request.estado === "aceptada" && (
                  <span className="text-sm font-semibold text-mint">Envío iniciado</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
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

function Relation({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <Card className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <p className="mt-2 break-words font-semibold">{value}</p>
      <p className="mt-1 break-words text-xs text-muted-foreground">{detail}</p>
    </Card>
  );
}

/** Cercanía al proveedor (50 %) y tarifa por hora más baja (50 %). Solo usa datos internos. */
function elegirTransporte(fletes: FleteRow[], lat: number, lng: number): FleteRow | undefined {
  const candidatos = fletes.filter((item) => item.estado === "en_ruta");
  const puntaje = (item: FleteRow) => {
    const distancia =
      item.origen_latitud != null && item.origen_longitud != null
        ? haversineKm(lat, lng, item.origen_latitud, item.origen_longitud)
        : 500;
    return distancia * 0.5 + item.tarifa_hora_usd * 0.5;
  };
  return [...candidatos].sort((a, b) => puntaje(a) - puntaje(b))[0];
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = {
    abierta: "Abierta",
    en_proceso: "En proceso",
    completada: "Completada",
    solicitada: "Esperando respuesta",
    presupuesto_enviado: "Presupuesto recibido",
    aceptada: "Aceptada",
    rechazada: "Rechazada",
    cancelada: "Cancelada",
  };
  const color =
    status === "en_proceso" || status === "presupuesto_enviado" || status === "aceptada"
      ? "bg-primary/15 text-primary"
      : status === "abierta" || status === "solicitada"
        ? "bg-amber/15 text-amber"
        : "bg-muted text-muted-foreground";
  return (
    <span className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-semibold", color)}>
      {labels[status] ?? status}
    </span>
  );
}

function EmptyState({
  title,
  detail,
  onAction,
}: {
  title: string;
  detail: string;
  onAction?: () => void;
}) {
  return (
    <Card className="flex flex-col items-center gap-3 px-5 py-10 text-center">
      <MapPin className="h-8 w-8 text-muted-foreground" />
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <p className="max-w-md text-sm text-muted-foreground">{detail}</p>
      {onAction && <Button onClick={onAction}>Crear solicitud</Button>}
    </Card>
  );
}

function LoadingCard({ label }: { label: string }) {
  return (
    <Card className="flex items-center gap-3 text-sm text-muted-foreground">
      <LoaderCircle className="av-spin h-5 w-5 text-primary" />
      {label}
    </Card>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <Card className="border-amber/30">
      <p role="alert" className="font-semibold text-amber">
        No se pudo cargar la información
      </p>
      <p className="mt-1 break-words text-sm text-muted-foreground">{message}</p>
    </Card>
  );
}
