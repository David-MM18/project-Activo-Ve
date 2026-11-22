export interface LatLng {
  lat: number;
  lng: number;
}

export interface CorridorNode extends LatLng {
  id: string;
  name: string;
}

/** Nodos del corredor Puerto Cabello – Valencia – Caracas. */
export const CORRIDOR_NODES: CorridorNode[] = [
  { id: "pc", name: "Puerto Cabello", lat: 10.4731, lng: -68.0125 },
  { id: "vln", name: "Valencia", lat: 10.254, lng: -67.953 },
  { id: "ccs", name: "Caracas", lat: 10.4806, lng: -66.9036 },
];

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  /** Geometría de la ruta en [lat, lng], lista para Leaflet. */
  geometry: [number, number][];
}

const OSRM = "https://router.project-osrm.org";

/**
 * Calcula una ruta de conducción con OSRM (Open Source Routing Machine, gratis
 * y sin API key). Acepta 2 o más puntos para rutas con vías intermedias.
 * Devuelve `null` si la API no responde (offline / sin conexión).
 */
export async function fetchRoute(points: LatLng[]): Promise<RouteResult | null> {
  if (points.length < 2) return null;
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `${OSRM}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: {
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }[];
    };
    const route = data.routes?.[0];
    if (!route) return null;
    return {
      distanceKm: route.distance / 1000,
      durationMin: route.duration / 60,
      geometry: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    };
  } catch {
    return null;
  }
}

export function formatDistance(km: number): string {
  return `${km.toLocaleString("es-VE", { maximumFractionDigits: 0 })} km`;
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/**
 * Dirección legible del punto tocado en el mapa (OpenStreetMap Nominatim, gratis).
 * Devuelve `null` si el servicio no responde; la UI muestra la coordenada en ese caso.
 */
export async function reverseGeocode(point: LatLng): Promise<string | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=es&zoom=17&lat=${point.lat}&lon=${point.lng}`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const a = data.address ?? {};
    const street = [a["road"], a["house_number"]].filter(Boolean).join(" ");
    const place = a["suburb"] ?? a["neighbourhood"] ?? a["village"] ?? a["town"] ?? a["city"];
    const parts = [street, place, a["state"]].filter(Boolean);
    return parts.length ? parts.join(", ") : (data.display_name ?? null);
  } catch {
    return null;
  }
}
