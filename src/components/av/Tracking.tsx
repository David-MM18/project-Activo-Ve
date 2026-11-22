/**
 * Seguimiento de envíos (tabla envios + v_ordenes_operativas). Lista los envíos con
 * filtro de estado y muestra el mapa de la ruta guardada. Para el transportista solo
 * aparecen sus envíos. La planta ve al transportista asignado (sin capacidad) y confirma la
 * entrega escaneando el QR; el transportista muestra el QR de entrega (EntregaQr.tsx).
 */
import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, Truck } from "lucide-react";
import { Card, Pills } from "@/components/av/ui";
import { ShipmentMap } from "@/components/av/ShipmentMap";
import { DatosTransportista, EscanerEntrega, QrEntregaConductor } from "@/components/av/EntregaQr";
import { Button } from "@/components/ui/button";
import {
  fetchEnvios,
  fetchFletes,
  fetchOrdenesOperativas,
  type FleteRow,
  type OrdenOperativa,
  type ShipmentRow,
} from "@/lib/api";
import { formatDistance, formatDuration } from "@/lib/routing";
import { cn } from "@/lib/utils";

const filters = ["Todos", "En camino", "Entregados"] as const;
type Filter = (typeof filters)[number];

export function Tracking({
  role,
  fleteIds,
}: {
  role: "comprador" | "vendedor" | "transportista";
  fleteIds?: string[];
}) {
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [orders, setOrders] = useState<OrdenOperativa[]>([]);
  const [fletes, setFletes] = useState<FleteRow[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<Filter>("Todos");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [shipmentRows, orderRows, freightRows] = await Promise.all([
        fetchEnvios(),
        fetchOrdenesOperativas(),
        fetchFletes(true),
      ]);
      setShipments(shipmentRows);
      setOrders(orderRows);
      setFletes(freightRows);
      setSelectedId((current) =>
        shipmentRows.some((row) => row.id === current) ? current : (shipmentRows[0]?.id ?? ""),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el seguimiento.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const filtered = shipments.filter((shipment) => {
    if (fleteIds && (!shipment.flete_id || !fleteIds.includes(shipment.flete_id))) return false;
    if (filter === "Todos") return true;
    return filter === "En camino"
      ? shipment.estado === "en_camino"
      : shipment.estado === "entregado";
  });
  const selected = filtered.find((shipment) => shipment.id === selectedId) ?? filtered[0];
  const order = selected ? orders.find((row) => row.id === selected.orden_id) : undefined;

  if (loading)
    return (
      <Card className="flex items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="av-spin" />
        Cargando envíos guardados…
      </Card>
    );
  if (error)
    return (
      <Card className="space-y-3">
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw />
          Reintentar
        </Button>
      </Card>
    );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Envíos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Las rutas se calculan entre el punto del proveedor y la ubicación seleccionada por la
            planta.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw />
          Actualizar
        </Button>
      </div>
      <Pills options={filters} value={filter} onChange={setFilter} />

      {filtered.length === 0 ? (
        <Card className="py-10 text-center">
          <Truck className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">No hay envíos en este estado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando se acepte un presupuesto, se calculará la ruta y aparecerá aquí.
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
          <div className="space-y-3">
            {filtered.map((shipment) => {
              const linkedOrder = orders.find((row) => row.id === shipment.orden_id);
              return (
                <button
                  key={shipment.id}
                  type="button"
                  onClick={() => setSelectedId(shipment.id)}
                  className={cn(
                    "w-full rounded-2xl border border-border bg-card p-4 text-left",
                    selected?.id === shipment.id && "border-primary ring-1 ring-primary",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {linkedOrder?.codigo_orden ?? shipment.orden_id.slice(0, 8)}
                    </span>
                    <ShipmentStatus status={shipment.estado} />
                  </div>
                  <p className="mt-3 font-semibold">
                    {shipment.origen_nombre} → {shipment.destino_nombre}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {shipment.distancia_km != null
                      ? formatDistance(shipment.distancia_km)
                      : "Ruta calculada"}
                    {shipment.duracion_minutos != null
                      ? ` · ${formatDuration(shipment.duracion_minutos)}`
                      : ""}
                  </p>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="min-w-0 space-y-4">
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {order?.codigo_orden ?? "Envío"} ·{" "}
                      {role === "comprador"
                        ? "Para tu planta"
                        : role === "transportista"
                          ? "Asignado a este transporte"
                          : "Envío asignado"}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold">
                      {order?.descripcion_falla ?? "Repuesto solicitado"}
                    </h3>
                  </div>
                  <ShipmentStatus status={selected.estado} />
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-xs text-muted-foreground">Origen</p>
                    <p className="mt-1 text-sm font-semibold">{selected.origen_nombre}</p>
                  </div>
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-xs text-muted-foreground">Destino</p>
                    <p className="mt-1 text-sm font-semibold">{selected.destino_nombre}</p>
                  </div>
                </div>
              </Card>
              {role === "comprador" && selected.flete_id && (
                <DatosTransportista envioId={selected.id} />
              )}
              {role === "comprador" && selected.estado === "en_camino" && (
                <EscanerEntrega envio={selected} onEntregado={() => void load()} />
              )}
              {role === "comprador" && selected.estado === "entregado" && selected.entregado_en && (
                <Card className="text-sm">
                  Entrega confirmada el {new Date(selected.entregado_en).toLocaleString("es-VE")}.
                </Card>
              )}
              {role === "transportista" && selected.estado === "en_camino" && selected.flete_id && (
                <QrEntregaConductor envio={selected} fleteId={selected.flete_id} />
              )}
              <Card className="space-y-3">
                <div>
                  <h4 className="font-semibold">Ruta del envío</h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selected.flete_id
                      ? `Empresa de transporte: ${fletes.find((flete) => flete.id === selected.flete_id)?.empresa_transporte ?? "asignada"}`
                      : "Transporte por confirmar"}
                    {" · "}Posición simulada del recorrido.
                  </p>
                </div>
                <ShipmentMap
                  origin={{ lat: selected.origen_latitud, lng: selected.origen_longitud }}
                  destination={{ lat: selected.destino_latitud, lng: selected.destino_longitud }}
                  route={selected.ruta_geojson}
                  className="h-[300px] sm:h-[420px]"
                />
              </Card>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ShipmentStatus({ status }: { status: string }) {
  const label =
    status === "en_camino"
      ? "En camino"
      : status === "entregado"
        ? "Entregado"
        : status === "preparando"
          ? "Preparando"
          : "Cancelado";
  const color =
    status === "en_camino"
      ? "bg-primary/15 text-primary"
      : status === "entregado"
        ? "bg-mint/15 text-mint"
        : "bg-muted text-muted-foreground";
  return <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", color)}>{label}</span>;
}
