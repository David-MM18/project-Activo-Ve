/**
 * Última vez que cada rol abrió el chat de una solicitud. Los mensajes posteriores a esa fecha
 * cuentan como no leídos. Se guarda en el navegador (localStorage) por rol y solicitud.
 */
const CLAVE = "activo-ve-chat-leido";
const EVENTO = "activo-ve-chat-leido";
const SIN_LEER = "1970-01-01T00:00:00.000Z";

type Lecturas = Record<string, string>;

function leer(): Lecturas {
  try {
    return JSON.parse(window.localStorage.getItem(CLAVE) ?? "{}") as Lecturas;
  } catch {
    return {};
  }
}

/** Fecha desde la que los mensajes de la solicitud cuentan como no leídos para ese rol. */
export function ultimaLectura(solicitudId: string, rol: string): string {
  return leer()[`${rol}:${solicitudId}`] ?? SIN_LEER;
}

/** Marca el chat como leído ahora y avisa a los contadores de la pantalla. */
export function marcarChatLeido(solicitudId: string, rol: string): void {
  const lecturas = leer();
  lecturas[`${rol}:${solicitudId}`] = new Date().toISOString();
  window.localStorage.setItem(CLAVE, JSON.stringify(lecturas));
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: solicitudId }));
}

/** Escucha los cambios de lectura. Devuelve la función para dejar de escuchar. */
export function suscribirLecturas(alCambiar: () => void): () => void {
  window.addEventListener(EVENTO, alCambiar);
  return () => window.removeEventListener(EVENTO, alCambiar);
}
