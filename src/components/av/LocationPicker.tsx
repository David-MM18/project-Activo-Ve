/**
 * Selector de punto en el mapa (Leaflet + OpenStreetMap): tocar o arrastrar el marcador
 * entrega latitud y longitud. Lo usan el registro (base del transportista, sedes de la
 * planta/taller), la nueva solicitud y la publicación de rutas.
 */
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { LoaderCircle, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Site } from "@/lib/registration";

export function LocationPicker({
  point,
  onChange,
}: {
  point: Site["point"];
  onChange: (point: NonNullable<Site["point"]>) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const instance = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const update = useRef(onChange);
  const initialPoint = useRef(point);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    update.current = onChange;
    initialPoint.current = point;
  }, [onChange, point]);
  useEffect(() => {
    if (!point || !instance.current) return;
    const target = instance.current;
    import("leaflet").then((L) => {
      if (instance.current !== target) return;
      const icon = L.divIcon({
        className: "av-map-icon",
        html: '<span class="av-map-pin av-map-pin--destination"></span>',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      if (marker.current) {
        marker.current.setLatLng([point.lat, point.lng]);
      } else {
        const pin = L.marker([point.lat, point.lng], { icon, draggable: true }).addTo(target);
        pin.on("dragend", () => {
          const position = pin.getLatLng();
          update.current({ lat: position.lat, lng: position.lng });
        });
        marker.current = pin;
      }
      target.setView([point.lat, point.lng], 14);
    });
  }, [point?.lat, point?.lng]);
  useEffect(() => {
    let disposed = false;
    let ownedMap: LeafletMap | null = null;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    setStatus("loading");
    import("leaflet")
      .then((L) => {
        if (disposed || !node.current) return;
        const start = initialPoint.current;
        const map = L.map(node.current, { scrollWheelZoom: false }).setView(
          start ? [start.lat, start.lng] : [10.245, -67.99],
          start ? 14 : 10,
        );
        ownedMap = map;
        instance.current = map;
        const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
        });
        // Un solo teselo que falla no debe tapar el mapa: se muestra el error
        // solo si no llega ninguna calle en un tiempo razonable.
        let loaded = false;
        tiles.on("tileload", () => {
          loaded = true;
          if (!disposed) setStatus("ready");
        });
        giveUp = setTimeout(() => {
          if (!disposed && !loaded) setStatus("error");
        }, 8000);
        tiles.addTo(map);
        const icon = L.divIcon({
          className: "av-map-icon",
          html: '<span class="av-map-pin av-map-pin--destination"></span>',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        function putPin(lat: number, lng: number) {
          marker.current?.remove();
          const pin = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
          pin.on("dragend", () => {
            const position = pin.getLatLng();
            update.current({ lat: position.lat, lng: position.lng });
          });
          marker.current = pin;
        }
        if (start) putPin(start.lat, start.lng);
        map.on("click", (event) => {
          putPin(event.latlng.lat, event.latlng.lng);
          update.current({ lat: event.latlng.lat, lng: event.latlng.lng });
        });
      })
      .catch(() => {
        if (!disposed) setStatus("error");
      });
    return () => {
      disposed = true;
      if (giveUp) clearTimeout(giveUp);
      ownedMap?.remove();
      instance.current = null;
      marker.current = null;
    };
  }, [retry]);
  return (
    <div className="space-y-2">
      <div className="relative isolate h-[320px] overflow-hidden rounded-lg border border-border sm:h-[380px]">
        <div
          ref={node}
          className="h-full w-full"
          title="Seleccionar un punto; arrastrar el marcador para ajustarlo"
          aria-label="Seleccionar ubicación en el mapa"
        />
        {status !== "ready" && (
          <div
            role="status"
            className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-3 bg-card/95"
          >
            {status === "loading" ? (
              <>
                <LoaderCircle className="av-spin text-primary" />
                Cargando mapa…
              </>
            ) : (
              <>
                <p>No se pudieron cargar las calles.</p>
                <Button type="button" onClick={() => setRetry((n) => n + 1)}>
                  <RefreshCw />
                  Reintentar
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <MapPin className="h-4 w-4 shrink-0" />
        {point ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` : "Punto pendiente"}
      </p>
    </div>
  );
}
