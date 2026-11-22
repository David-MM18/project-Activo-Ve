/**
 * Cuentas de demostración: en la pantalla de acceso, cada tipo de cuenta trae su correo y
 * contraseña escritos. Se crean con supabase/scripts/datos_simulados.sql. Son solo para la demo:
 * quitar este archivo antes de usar la plataforma con cuentas reales.
 */
export type CuentaDemo = { correo: string; password: string; etiqueta: string };

export const CUENTAS_DEMO: Record<"comprador" | "vendedor" | "conductor", CuentaDemo> = {
  comprador: { correo: "planta1@demo.com", password: "demo1234", etiqueta: "Comprador" },
  vendedor: { correo: "taller1@demo.com", password: "demo1234", etiqueta: "Vendedor" },
  conductor: { correo: "transporte1@demo.com", password: "demo1234", etiqueta: "Transportista" },
};

export type RolDemo = keyof typeof CUENTAS_DEMO;
