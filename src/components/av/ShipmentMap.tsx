import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LatLng } from "@/lib/routing";

export function ShipmentMap({
  origin,
  destination,
  route,
  className = "h-[360px]",
}: {
  origin: LatLng;
  destination: LatLng;
  route: [number, number][] | null;
  className?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    setState("loading");

    import("leaflet")
      .then((L) => {
        if (disposed || !element.current) return;
        map = L.map(element.current, { scrollWheelZoom: false });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
        }).addTo(map);
        const originPoint: [number, number] = [origin.lat, origin.lng];
        const destinationPoint: [number, number] = [destination.lat, destination.lng];
        const points = route?.length ? route : [originPoint, destinationPoint];
        L.polyline(points, { color: "#AEFE2E", weight: 5, opacity: 0.9 }).addTo(map);
        L.marker(originPoint).addTo(map).bindPopup("Origen del envío");
        L.marker(destinationPoint).addTo(map).bindPopup("Destino del envío");
        const truck = L.marker(points[0]!, {
          icon: L.divIcon({
            className: "av-map-icon",
            html: '<span class="av-map-pin av-map-pin--truck">🚚</span>',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        })
          .addTo(map)
          .bindPopup("Posición simulada del transporte");
        map.fitBounds(points, { padding: [32, 32] });
        setState("ready");

        if (points.length > 1) {
          let index = 0;
          timer = setInterval(() => {
            if (disposed) return;
            const point = points[index];
            if (point) truck.setLatLng(point);
            index = (index + 1) % points.length;
          }, 500);
        }
      })
      .catch(() => {
        if (!disposed) setState("error");
      });

    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      map?.remove();
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng, route, retry]);

  return (
    <div
      className={`relative isolate overflow-hidden rounded-2xl border border-border ${className}`}
    >
      <div ref={element} className="h-full w-full" aria-label="Ruta calculada del envío" />
      {state !== "ready" && (
        <div
          role="status"
          className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-3 bg-card/95"
        >
          {state === "loading" ? (
            <>
              <LoaderCircle className="av-spin h-8 w-8 text-primary" />
              Calculando y cargando mapa…
            </>
          ) : (
            <>
              <p className="text-sm">No se pudo cargar el mapa.</p>
              <Button type="button" onClick={() => setRetry((n) => n + 1)}>
                <RefreshCw />
                Reintentar
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
