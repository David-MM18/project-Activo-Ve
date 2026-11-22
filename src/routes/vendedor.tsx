import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bell, LoaderCircle, RefreshCw, Send } from "lucide-react";
import { Card, PageTitle, Pills, Shell } from "@/components/av/ui";
import { ChatModal } from "@/components/av/ChatModal";
import { Tracking } from "@/components/av/Tracking";
import { Button } from "@/components/ui/button";
import {
  fetchInventarioTaller,
  fetchSolicitudesCotizacion,
  fetchTalleres,
  isSupabaseConfigured,
  responderPresupuesto,
  type InventarioTallerRow,
  type SolicitudCotizacion,
  type TallerRow,
} from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/vendedor")({
  head: () => ({
    meta: [
      { title: "Vendedor · activo-ve" },
      {
        name: "description",
        content: "Solicitudes de chat y presupuesto, inventario y envíos del taller.",
      },
      { property: "og:title", content: "Vendedor · activo-ve" },
      { property: "og:description", content: "Responde a las solicitudes de las plantas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Vendedor,
});

const tabs = ["Solicitudes", "Inventario", "Envíos"] as const;

function Vendedor() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Solicitudes");
  const [talleres, setTalleres] = useState<TallerRow[]>([]);
  const [tallerId, setTallerId] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!isSupabaseConfigured) {
      setError("No hay conexión con la plataforma para cargar solicitudes e inventario.");
      return;
    }
    fetchTalleres()
      .then((rows) => {
        if (cancelled) return;
        setTalleres(rows);
        setTallerId((current) =>
          rows.some((row) => row.id === current) ? current : (rows[0]?.id ?? ""),
        );
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudieron cargar los talleres.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = talleres.find((item) => item.id === tallerId);

  return (
    <Shell>
      <PageTitle
        kicker={selected?.zona_industrial ?? "Proveedor del corredor"}
        title="Panel del vendedor"
      />

      <div className="mb-5 max-w-xl">
        <label className="block text-sm font-medium">
          Taller activo
          <select
            value={tallerId}
            onChange={(event) => setTallerId(event.target.value)}
            className="mt-2 w-full rounded-xl border border-input bg-card px-3 py-2.5"
          >
            {talleres.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Pills options={tabs} value={tab} onChange={setTab} />
      {error && (
        <Card className="mb-4 border-amber/30">
          <p role="alert" className="text-sm text-amber">
            {error}
          </p>
        </Card>
      )}
      {tab === "Solicitudes" && tallerId && (
        <SolicitudesInbox
          key={`${tallerId}-${refresh}`}
          tallerId={tallerId}
          seller={selected?.nombre ?? "Taller"}
          onRefresh={() => setRefresh((value) => value + 1)}
        />
      )}
      {tab === "Inventario" && tallerId && (
        <InventoryPanel key={`inventory-${tallerId}`} tallerId={tallerId} />
      )}
      {tab === "Envíos" && <Tracking role="vendedor" />}
    </Shell>
  );
}

function SolicitudesInbox({
  tallerId,
  seller,
  onRefresh,
}: {
  tallerId: string;
  seller: string;
  onRefresh: () => void;
}) {
  const [requests, setRequests] = useState<SolicitudCotizacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [hours, setHours] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRequests(await fetchSolicitudesCotizacion({ tallerId }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar las solicitudes.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    const supabase = getSupabase();
    const channel = supabase
      ?.channel(`solicitudes-vendedor-${tallerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "solicitudes_cotizacion",
          filter: `taller_id=eq.${tallerId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [tallerId]);

  async function sendQuote(request: SolicitudCotizacion) {
    if (Number(price) <= 0 || Number(hours) <= 0) {
      setError("Indica un precio y un plazo mayores que cero.");
      return;
    }
    setBusyId(request.id);
    setError("");
    try {
      await responderPresupuesto(request.id, Number(price), Number(hours), seller);
      setPrice("");
      setHours("");
      await load();
      onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar el presupuesto.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading)
    return (
      <Card className="flex items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="av-spin" />
        Cargando solicitudes guardadas…
      </Card>
    );
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Solicitudes de plantas</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chat y presupuesto vinculados a cada orden.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw />
          Actualizar
        </Button>
      </div>
      {error && (
        <Card className="border-amber/30">
          <p role="alert" className="text-sm text-amber">
            {error}
          </p>
        </Card>
      )}
      {requests.length === 0 ? (
        <Card className="py-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">No hay solicitudes nuevas</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando una planta solicite un chat y presupuesto, aparecerá aquí.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {requests.map((request) => (
            <Card key={request.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {request.orden?.codigo_orden} · {request.orden?.planta_nombre}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold">
                    {request.producto_solicitado}
                  </h3>
                </div>
                <Status status={request.estado} />
              </div>
              <p className="text-sm text-muted-foreground">{request.mensaje_inicial}</p>
              {request.aviso_estado === "pendiente_configuracion" && (
                <p className="rounded-lg bg-amber/10 p-3 text-xs text-amber">
                  Nueva solicitud visible en esta bandeja. El correo/Telegram externo requiere un
                  canal verificado.
                </p>
              )}
              <ChatModal
                requestId={request.id}
                seller={request.orden?.planta_nombre ?? "Planta"}
                title={`Chat · ${request.orden?.codigo_orden ?? "Solicitud"}`}
                role="vendedor"
                senderName={seller}
              />
              {request.estado === "solicitada" && (
                <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block text-sm">
                    Presupuesto (USD)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      placeholder="Ej. 420"
                      className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                    />
                  </label>
                  <label className="block text-sm">
                    Plazo (horas)
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={hours}
                      onChange={(event) => setHours(event.target.value)}
                      placeholder="Ej. 18"
                      className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                    />
                  </label>
                  <Button disabled={busyId === request.id} onClick={() => void sendQuote(request)}>
                    {busyId === request.id ? <LoaderCircle className="av-spin" /> : <Send />}
                    Enviar oferta
                  </Button>
                </div>
              )}
              {request.estado === "presupuesto_enviado" && request.precio_ofertado_usd != null && (
                <p className="rounded-xl bg-muted p-3 text-sm">
                  Oferta enviada: <strong>{formatMoney(request.precio_ofertado_usd, "USD")}</strong>{" "}
                  · {request.plazo_ofertado_hrs} horas.
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

function InventoryPanel({ tallerId }: { tallerId: string }) {
  const [items, setItems] = useState<InventarioTallerRow[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetchInventarioTaller(tallerId)
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el inventario.");
      });
    return () => {
      cancelled = true;
    };
  }, [tallerId]);
  if (error)
    return (
      <Card>
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      </Card>
    );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {items.map((item) => (
        <Card key={item.id}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-semibold">{item.producto}</h3>
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                item.disponible && item.cantidad > 0
                  ? "bg-primary/15 text-primary"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {item.cantidad > 0 ? "Disponible" : "Agotado"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{item.descripcion}</p>
          <div className="mt-4 flex justify-between border-t border-border pt-3 text-sm">
            <span>
              {item.cantidad} {item.unidad}
            </span>
            <strong>{formatMoney(item.precio_usd, "USD")}</strong>
          </div>
        </Card>
      ))}
      {items.length === 0 && (
        <Card className="md:col-span-2">
          <p className="text-sm text-muted-foreground">
            Este taller todavía no tiene productos cargados.
          </p>
        </Card>
      )}
    </div>
  );
}

function Status({ status }: { status: string }) {
  const label =
    status === "solicitada"
      ? "Nueva solicitud"
      : status === "presupuesto_enviado"
        ? "Presupuesto enviado"
        : status === "aceptada"
          ? "Aceptada"
          : status;
  const color =
    status === "aceptada"
      ? "bg-primary/15 text-primary"
      : status === "presupuesto_enviado"
        ? "bg-mint/15 text-mint"
        : "bg-amber/15 text-amber";
  return <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", color)}>{label}</span>;
}
