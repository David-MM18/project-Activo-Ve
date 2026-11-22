/**
 * Reglas de validación del registro (zod): empresa (planta o taller) y transportista.
 * Las mismas reglas se usan en el formulario de components/av/Access.tsx antes de llamar
 * a la base. `accountRoles` define los tres tipos de cuenta y a qué panel llevan.
 */
import { z } from "zod";

export const accountRoles = [
  { id: "comprador", name: "Comprador", subtitle: "Empresa / planta", panel: "/planta" },
  { id: "vendedor", name: "Vendedor", subtitle: "Taller / proveedor", panel: "/vendedor" },
  { id: "conductor", name: "Conductor", subtitle: "Transporte de carga", panel: "/conductor" },
] as const;
export type AccountRole = (typeof accountRoles)[number]["id"];
export type Site = {
  id: number;
  name: string;
  use: string;
  address: string;
  point: { lat: number; lng: number } | null;
};
export const siteSchema = z.object({
  name: z.string().trim().min(1, "Indica el nombre de la ubicación."),
  address: z.string().trim().min(1, "Indica la dirección de la ubicación."),
  point: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});
export const companySchema = z.object({
  name: z.string().trim().min(1, "Indica el nombre de la empresa."),
  rif: z
    .string()
    .trim()
    .regex(/^[JG]-?\d{8}-?\d$/, "El RIF empieza con J- o G- (ejemplo J-12345678-9)."),
  email: z.string().email("Revisa el correo."),
  contact: z.string().trim().min(1, "Indica tu contacto."),
  sites: z.array(siteSchema).min(1, "Agrega al menos una ubicación."),
});
export const driverSchema = z.object({
  name: z.string().trim().min(1, "Indica tu nombre."),
  cedula: z
    .string()
    .trim()
    .regex(/^[VE]-?\d{6,9}$/, "La cédula empieza con V- o E- (ejemplo V-12345678)."),
  email: z.string().email("Revisa el correo."),
  contact: z.string().trim().min(1, "Indica tu contacto."),
  license: z.string().trim().min(1, "Indica tu licencia."),
  vehicle: z.string().trim().min(1, "Indica el vehículo."),
  plate: z.string().trim().min(1, "Indica la placa."),
  maxKg: z.coerce.number().positive("La carga máxima debe ser mayor que cero."),
  cargo: z.string().trim().min(1, "Indica qué puedes transportar."),
  zone: z.string().trim().min(1, "Indica tu zona de operación."),
  basePoint: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});
