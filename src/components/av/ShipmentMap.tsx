/**
 * Mapa Leaflet de un envío: origen, destino, ruta por carretera y un marcador
 * que recorre la ruta como simulación (no es GPS). Leaflet se carga solo en el navegador.
 *
 * La ruta por carretera viene de OSRM. Si el envío no tiene una geometría real guardada
 * (por ejemplo, datos antiguos con solo origen y destino), se calcula con OSRM en ese
 * momento. Nunca se dibuja una línea recta entre dos puntos como si fuera la ruta:
 * si OSRM no responde, el mapa lo indica y ofrece reintentar.
 */
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchRoute, type LatLng } from "@/lib/routing";

type Status = "loading" | "ready" | "error";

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
  const [geometry, setGeometry] = useState<[number, number][] | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [retry, setRetry] = useState(0);

  // 1) Obtiene la geometría de la ruta: la guardada si es real, o la calculada con OSRM.
  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    // Una ruta real de carretera tiene muchos puntos; con 2 es solo una línea entre origen y destino.
    if (route && route.length > 2) {
      setGeometry(route);
      return;
    }
    setGeometry(null);
    const from = { lat: origin.lat, lng: origin.lng };
    const to = { lat: destination.lat, lng: destination.lng };
    fetchRoute([from, to]).then((result) => {
      if (cancelled) return;
      if (result) setGeometry(result.geometry);
      else setStatus("error");
    });
    return () => {
      cancelled = true;
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng, route, retry]);

  // 2) Dibuja el mapa con la geometría ya obtenida.
  useEffect(() => {
    if (!geometry) return;
    let disposed = false;
    let map: LeafletMap | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;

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
        L.polyline(geometry, { color: "#AEFE2E", weight: 5, opacity: 0.9 }).addTo(map);
        L.marker(originPoint).addTo(map).bindPopup("Origen del envío");
        L.marker(destinationPoint).addTo(map).bindPopup("Destino del envío");
        const truck = L.marker(geometry[0]!, {
          icon: L.divIcon({
            className: "av-map-icon",
            html: '<span class="av-map-pin av-map-pin--truck">🚚</span>',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        })
          .addTo(map)
          .bindPopup("Posición simulada del transporte");
        map.fitBounds(geometry, { padding: [32, 32] });
        setStatus("ready");

        if (geometry.length > 1) {
          let index = 0;
          timer = setInterval(() => {
            if (disposed) return;
            const point = geometry[index];
            if (point) truck.setLatLng(point);
            index = (index + 1) % geometry.length;
          }, 500);
        }
      })
      .catch(() => {
        if (!disposed) setStatus("error");
      });

    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      map?.remove();
    };
  }, [geometry, origin.lat, origin.lng, destination.lat, destination.lng]);

  return (
    <div
      className={`relative isolate overflow-hidden rounded-2xl border border-border ${className}`}
    >
      <div ref={element} className="h-full w-full" aria-label="Ruta calculada del envío" />
      {status !== "ready" && (
        <div
          role="status"
          className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-3 bg-card/95 p-4 text-center"
        >
          {status === "loading" ? (
            <>
              <LoaderCircle className="av-spin h-8 w-8 text-primary" />
              Calculando la ruta por carretera…
            </>
          ) : (
            <>
              <p className="text-sm">
                No se pudo calcular la ruta por carretera. El servicio de rutas no respondió.
              </p>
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
