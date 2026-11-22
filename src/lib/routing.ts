/**
 * Rutas y geocodificación con servicios abiertos y gratuitos:
 *  - fetchRoute: OSRM (router.project-osrm.org) para distancia, tiempo y geometría.
 *  - reverseGeocode: Nominatim de OpenStreetMap para mostrar la dirección del punto del mapa.
 * Son servicios públicos: si no responden, las vistas lo indican y no inventan datos.
 */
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

/**
 * Servidores OSRM públicos. El primero es el principal; el segundo responde cuando el
 * principal limita las consultas (HTTP 429) o está caído.
 */
const OSRM_SERVERS = [
  "https://router.project-osrm.org",
  "https://routing.openstreetmap.de/routed-car",
];

/** Espera breve entre reintentos para no saturar un servicio público. */
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Calcula una ruta de conducción con OSRM (Open Source Routing Machine, gratis
 * y sin API key). Acepta 2 o más puntos para rutas con vías intermedias.
 *
 * Prueba cada servidor con un reintento. Si ninguno responde, devuelve `null`
 * (sin conexión o servicio saturado). Si responde pero no hay ruta entre los
 * puntos, también devuelve `null` sin reintentar.
 */
export async function fetchRoute(points: LatLng[]): Promise<RouteResult | null> {
  if (points.length < 2) return null;
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  for (const server of OSRM_SERVERS) {
    const url = `${server}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url);
        if (res.status === 429 || res.status >= 500) {
          await wait(600 * (attempt + 1));
          continue;
        }
        if (!res.ok) break;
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
        await wait(600 * (attempt + 1));
      }
    }
  }
  return null;
}

/** Mismo punto de origen y destino: no hay viaje que calcular. */
export function mismoPunto(a: LatLng, b: LatLng): boolean {
  return Math.abs(a.lat - b.lat) < 0.0001 && Math.abs(a.lng - b.lng) < 0.0001;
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
