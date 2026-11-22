import { z } from "zod";

export const accountRoles = [
  { id: "comprador", name: "Comprador", subtitle: "Empresa / planta", panel: "/planta" },
  { id: "vendedor", name: "Vendedor", subtitle: "Taller / proveedor", panel: "/vendedor" },
  { id: "conductor", name: "Conductor", subtitle: "Transporte de carga", panel: "/conductor" },
] as const;
export type AccountRole = (typeof accountRoles)[number]["id"];
export type Site = { id: number; name: string; use: string; address: string; point: { lat: number; lng: number } | null };
export const siteSchema = z.object({
  name: z.string().trim().min(1, "Indica el nombre de la ubicación."),
  address: z.string().trim().min(1, "Indica la dirección de la ubicación."),
  point: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});
export const companySchema = z.object({
  name: z.string().trim().min(1, "Indica el nombre de la empresa."),
  rif: z.string().trim().min(1, "Indica el RIF."),
  email: z.string().email("Revisa el correo."),
  contact: z.string().trim().min(1, "Indica tu contacto."),
  sites: z.array(siteSchema).min(1, "Agrega al menos una ubicación."),
});
export const driverSchema = z.object({
  name: z.string().trim().min(1, "Indica tu nombre."),
  cedula: z.string().trim().min(1, "Indica tu cédula."),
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