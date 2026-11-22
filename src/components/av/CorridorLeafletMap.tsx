/**
 * Mapa del corredor Puerto Cabello – Valencia – Caracas de la portada. Calcula la ruta
 * entre dos nodos con OSRM y muestra la ubicación del usuario con geolocalización del navegador.
 */
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker, Polyline } from "leaflet";
import { LocateFixed, LoaderCircle, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CORRIDOR_NODES,
  fetchRoute,
  formatDistance,
  formatDuration,
  type RouteResult,
} from "@/lib/routing";
import { cn } from "@/lib/utils";

interface RouteLayer {
  polyline: Polyline;
  vehicle: Marker | null;
}

/**
 * Mapa real (Leaflet + OpenStreetMap) del corredor, con:
 * - ruta de conducción calculada en vivo con OSRM (gratis, sin API key),
 * - un vehículo que se mueve en "tiempo real" a lo largo de la ruta,
 * - geolocalización (GPS) del usuario,
 * - botones para ubicar rápido por nodo (Puerto Cabello / Valencia / Caracas).
 */
export function CorridorLeafletMap({ className = "h-[420px]" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const nodeMarkersRef = useRef<Marker[]>([]);
  const routeLayerRef = useRef<RouteLayer | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [originId, setOriginId] = useState("ccs");
  const [destId, setDestId] = useState("pc");
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  // 1) Inicializa el mapa y los marcadores de nodo.
  useEffect(() => {
    let disposed = false;
    let ownedMap: LeafletMap | null = null;
    setStatus("loading");
    import("leaflet")
      .then((L) => {
        if (disposed || !containerRef.current) return;
        const map = L.map(containerRef.current, { scrollWheelZoom: false });
        ownedMap = map;
        mapRef.current = map;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
        }).addTo(map);
        nodeMarkersRef.current = CORRIDOR_NODES.map((n) =>
          L.marker([n.lat, n.lng], {
            icon: L.divIcon({
              className: "av-map-icon",
              html: '<span class="av-map-pin"></span>',
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            }),
          })
            .addTo(map)
            .bindPopup(`${n.name}<br>Nodo del corredor`),
        );
        map.fitBounds(
          CORRIDOR_NODES.map((n) => [n.lat, n.lng]),
          { padding: [40, 40] },
        );
        setStatus("ready");
      })
      .catch(() => {
        if (!disposed) setStatus("error");
      });
    return () => {
      disposed = true;
      ownedMap?.remove();
      mapRef.current = null;
      nodeMarkersRef.current = [];
      routeLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, [retry]);

  // 2) Calcula y dibuja la ruta cuando cambian origen/destino.
  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    if (!map) return;
    const origin = CORRIDOR_NODES.find((n) => n.id === originId);
    const dest = CORRIDOR_NODES.find((n) => n.id === destId);
    if (!origin || !dest) return;
    if (origin.id === dest.id) {
      setRoute(null);
      setRouteLoading(false);
      return;
    }

    let disposed = false;
    let animTimer: ReturnType<typeof setInterval> | null = null;
    setRouteLoading(true);
    setRoute(null);

    fetchRoute([origin, dest]).then(async (result) => {
      if (disposed) return;
      setRouteLoading(false);
      setRoute(result);
      if (!result) return;

      const L = await import("leaflet");
      if (disposed || mapRef.current !== map) return;

      routeLayerRef.current?.polyline.remove();
      routeLayerRef.current?.vehicle?.remove();
      const polyline = L.polyline(result.geometry, {
        color: "#AEFE2E",
        weight: 4,
        opacity: 0.85,
      }).addTo(map);
      const start = result.geometry[0];
      const vehicle = start
        ? L.marker(start, {
            icon: L.divIcon({
              className: "av-map-icon",
              html: '<span class="av-map-pin av-map-pin--truck">🚚</span>',
              iconSize: [32, 32],
              iconAnchor: [16, 16],
            }),
          }).addTo(map)
        : null;
      routeLayerRef.current = { polyline, vehicle };
      map.fitBounds(result.geometry, { padding: [50, 50] });

      // "Tiempo real": el vehículo recorre la ruta en bucle.
      if (vehicle && result.geometry.length > 1) {
        let idx = 0;
        animTimer = setInterval(() => {
          if (disposed || mapRef.current !== map) return;
          const point = result.geometry[idx];
          if (point) vehicle.setLatLng(point);
          idx = (idx + 1) % result.geometry.length;
        }, 90);
      }
    });

    return () => {
      disposed = true;
      if (animTimer) clearInterval(animTimer);
    };
  }, [originId, destId, status]);

  function locate() {
    if (!navigator.geolocation) {
      setLocationError("Este dispositivo no permite consultar tu ubicación.");
      return;
    }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const map = mapRef.current;
        if (!map) {
          setLocating(false);
          return;
        }
        const L = await import("leaflet");
        if (mapRef.current !== map) {
          setLocating(false);
          return;
        }
        userMarkerRef.current?.remove();
        userMarkerRef.current = L.marker([coords.latitude, coords.longitude], {
          icon: L.divIcon({
            className: "av-map-icon",
            html: '<span class="av-map-pin av-map-pin--user"></span>',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        })
          .addTo(map)
          .bindPopup("Tu ubicación actual")
          .openPopup();
        map.setView([coords.latitude, coords.longitude], 13);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError(
          "No se pudo obtener tu ubicación. Revisa el permiso e inténtalo de nuevo.",
        );
      },
      { timeout: 10000 },
    );
  }

  function focusNode(id: string) {
    const map = mapRef.current;
    const node = CORRIDOR_NODES.find((n) => n.id === id);
    if (map && node) map.setView([node.lat, node.lng], 11);
  }

  return (
    <div className="space-y-3">
      <div
        className={`relative isolate overflow-hidden rounded-2xl border border-border ${className}`}
      >
        <div
          ref={containerRef}
          className="h-full w-full"
          aria-label="Mapa del corredor con ruta calculada en vivo"
        />
        {status !== "ready" && (
          <div
            role="status"
            className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-3 bg-card/95"
          >
            {status === "loading" ? (
              <>
                <LoaderCircle className="av-spin h-8 w-8 text-primary" />
                <p className="text-sm">Cargando mapa…</p>
              </>
            ) : (
              <>
                <p className="text-sm">No se pudieron cargar las calles.</p>
                <Button type="button" onClick={() => setRetry((n) => n + 1)}>
                  <RefreshCw /> Reintentar
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <NodeSelect label="Desde" value={originId} onChange={setOriginId} />
        <NodeSelect label="Hasta" value={destId} onChange={setDestId} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {routeLoading
            ? "Calculando ruta con OSRM…"
            : route
              ? `Ruta calculada: ${formatDistance(route.distanceKm)} · ${formatDuration(route.durationMin)}`
              : originId === destId
                ? "Elige dos nodos distintos para calcular la ruta."
                : "Ruta no disponible por ahora: el servicio de rutas no respondió. Vuelve a elegir los nodos para reintentar."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={status !== "ready" || locating}
          onClick={locate}
        >
          {locating ? <LoaderCircle className="av-spin" /> : <LocateFixed />} Mi ubicación
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Ubicar por nodo">
        {CORRIDOR_NODES.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => focusNode(n.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground",
              (n.id === originId || n.id === destId) && "border-primary/50 text-primary",
            )}
          >
            <MapPin className="h-3.5 w-3.5" />
            {n.name}
          </button>
        ))}
      </div>

      {locationError && (
        <p role="alert" className="text-sm text-amber">
          {locationError}
        </p>
      )}
    </div>
  );
}

function NodeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="text-xs text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
      >
        {CORRIDOR_NODES.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </select>
    </label>
  );
}
