/**
 * Sesión del usuario en el navegador.
 *
 * Guarda { perfilId, rol, nombre, correo } en localStorage tras iniciar sesión o registrarse.
 * El perfilId es el UUID de la tabla `perfiles` de la base. Las vistas usan `useSesion()`
 * para saber si mostrar el panel o pedir inicio de sesión (ver components/av/Sesion.tsx).
 * Limitación del prototipo: no hay tokens firmados; la seguridad real llega con Supabase Auth.
 */
import { useEffect, useState } from "react";

export type RolCuenta = "comprador" | "vendedor" | "transportista";

export interface Sesion {
  perfilId: string;
  rol: RolCuenta;
  nombre: string;
  correo: string;
}

const CLAVE = "activo-ve-sesion";
const EVENTO = "activo-sesion";

export function leerSesion(): Sesion | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Sesion) : null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion: Sesion): void {
  window.localStorage.setItem(CLAVE, JSON.stringify(sesion));
  window.dispatchEvent(new Event(EVENTO));
}

export function cerrarSesion(): void {
  window.localStorage.removeItem(CLAVE);
  window.dispatchEvent(new Event(EVENTO));
}

/** Sesión actual. `listo` es false hasta leer el navegador (evita parpadeos en el servidor). */
export function useSesion(): { sesion: Sesion | null; listo: boolean } {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const actualizar = () => setSesion(leerSesion());
    actualizar();
    setListo(true);
    window.addEventListener(EVENTO, actualizar);
    window.addEventListener("storage", actualizar);
    return () => {
      window.removeEventListener(EVENTO, actualizar);
      window.removeEventListener("storage", actualizar);
    };
  }, []);
  return { sesion, listo };
}

export const ETIQUETA_ROL: Record<RolCuenta, string> = {
  comprador: "planta",
  vendedor: "taller",
  transportista: "transportista",
};

export const PANEL_ROL: Record<RolCuenta, string> = {
  comprador: "/planta",
  vendedor: "/vendedor",
  transportista: "/conductor",
};
