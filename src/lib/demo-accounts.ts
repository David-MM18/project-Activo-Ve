/**
 * Cuentas de demostración que la pantalla de acceso deja preparadas (una por tipo de usuario).
 * Se crean con supabase/scripts/datos_simulados.sql. Son solo para la demo: quitar este archivo
 * y los botones de acceso rápido antes de usar la plataforma con cuentas reales.
 */
export type CuentaDemo = { correo: string; password: string; etiqueta: string };

export const CUENTAS_DEMO: Record<"comprador" | "vendedor" | "conductor", CuentaDemo> = {
  comprador: { correo: "planta1@demo.com", password: "demo1234", etiqueta: "Comprador" },
  vendedor: { correo: "taller1@demo.com", password: "demo1234", etiqueta: "Vendedor" },
  conductor: { correo: "transporte1@demo.com", password: "demo1234", etiqueta: "Transportista" },
};

export type RolDemo = keyof typeof CUENTAS_DEMO;
