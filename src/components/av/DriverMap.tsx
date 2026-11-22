import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { LocateFixed, Maximize, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DriverMap({ routeId = "R-118", from = "Caracas", to = "Valencia" }: { routeId?: string; from?: string; to?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const userMarker = useRef<Marker | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    let disposed = false;
    let ownedMap: LeafletMap | null = null;
    setStatus("loading");
    import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      const instance = L.map(container.current, { scrollWheelZoom: false });
      ownedMap = instance;
      map.current = instance;
      instance.fitBounds([[10.15, -68.12], [10.58, -66.85]], { padding: [35, 35] });
      const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
        maxZoom: 19,
      });
      tiles.on("load", () => { if (!disposed) setStatus("ready"); });
      tiles.on("tileerror", () => { if (!disposed) setStatus("error"); });
      tiles.addTo(instance);
      const cities: Record<string, [number, number]> = { Caracas: [10.4806, -66.9036], Valencia: [10.254, -67.953], "Puerto Cabello": [10.4731, -68.0125] };
      const origin = cities[from];
      const destination = cities[to];
      const stops = routeId === "R-118" ? [
        { label: "Caracas · origen", lat: 10.4806, lng: -66.9036, type: "origin" },
        { label: "La Victoria · posición de ejemplo", lat: 10.2268, lng: -67.3312, type: "truck" },
        { label: "San Diego · destino", lat: 10.254, lng: -67.953, type: "destination" },
        { label: "Puerto Cabello", lat: 10.4731, lng: -68.0125, type: "origin" },
      ] : [
        ...(origin ? [{ label: `${from} · origen`, lat: origin[0], lng: origin[1], type: "origin" }] : []),
        ...(destination ? [{ label: `${to} · destino`, lat: destination[0], lng: destination[1], type: "destination" }] : []),
      ];
      for (const stop of stops) {
        L.marker([stop.lat, stop.lng], { icon: L.divIcon({ className: "av-map-icon", html: `<span class="av-map-pin av-map-pin--${stop.type}">${stop.type === "truck" ? "🚚" : ""}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] }) }).addTo(instance).bindPopup(`${stop.label}<br>Ubicación aproximada · Demo`);
      }
    }).catch(() => { if (!disposed) setStatus("error"); });
    return () => { disposed = true; ownedMap?.remove(); map.current = null; userMarker.current = null; };
  }, [retry, routeId, from, to]);

  function locate() {
    if (!navigator.geolocation) { setLocationError("Este dispositivo no permite consultar tu ubicación."); return; }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const instance = map.current;
      if (!instance) return;
      const L = await import("leaflet");
      if (map.current !== instance) return;
      userMarker.current?.remove();
      userMarker.current = L.marker([coords.latitude, coords.longitude], { icon: L.divIcon({ className: "av-map-icon", html: '<span class="av-map-pin av-map-pin--user"></span>', iconSize: [32, 32], iconAnchor: [16, 16] }) }).addTo(instance).bindPopup("Tu ubicación actual").openPopup();
      instance.setView([coords.latitude, coords.longitude], 13);
      setLocating(false);
    }, () => { setLocating(false); setLocationError("No se pudo obtener tu ubicación. Revisa el permiso de ubicación e intenta nuevamente."); }, { timeout: 10000 });
  }

  return <div className="space-y-3">
    <div className="relative isolate h-[420px] overflow-hidden rounded-lg border border-border sm:h-[480px]">
      <div ref={container} className="h-full w-full" aria-label="Mapa del corredor industrial" />
      {status !== "ready" && <div className="absolute inset-0 z-[1000] flex flex-col items-center justify-center gap-3 bg-card/95" role="status">
        {status === "loading" ? <><LoaderCircle className="av-spin h-8 w-8 text-primary" /><p className="text-sm">Cargando mapa…</p></> : <><p className="text-sm">No se pudieron cargar las calles.</p><Button onClick={() => setRetry((n) => n + 1)}><RefreshCw /> Reintentar</Button></>}
      </div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">{routeId} · {routeId === "R-118" ? "Posición del camión de ejemplo, no GPS en vivo" : "Origen y destino aproximados · Demo, no GPS en vivo"}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="icon" title="Ver todo el corredor" aria-label="Ver todo el corredor" disabled={status !== "ready"} onClick={() => map.current?.fitBounds([[10.15, -68.12], [10.58, -66.85]], { padding: [35, 35] })}><Maximize /></Button>
        <Button variant="outline" disabled={status !== "ready" || locating} onClick={locate}>{locating ? <LoaderCircle className="av-spin" /> : <LocateFixed />} Mi ubicación</Button>
      </div>
    </div>
    {locationError && <p role="alert" className="text-sm text-amber">{locationError}</p>}
  </div>;
}