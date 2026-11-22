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
/**
 * Documentos y contacto con formato fijo. La interfaz (Access.tsx) ya impide escribir de
 * más; estas reglas son la comprobación final antes de llamar a la base.
 *  - RIF: letra J o G, 8 dígitos, guion y dígito verificador (J-12345678-9).
 *  - Cédula: letra V o E y de 6 a 8 dígitos (V-12345678).
 *  - Teléfono WhatsApp: +58 y 10 dígitos (+584120000000).
 *  - Telegram: @usuario de 4 a 31 caracteres permitidos.
 *  - Licencia: solo dígitos, de 6 a 10.
 */
export const RIF_REGEX = /^[JG]-\d{8}-\d$/;
export const CEDULA_REGEX = /^[VE]-\d{6,8}$/;
export const TELEFONO_REGEX = /^\+58\d{10}$/;
export const TELEGRAM_REGEX = /^@[A-Za-z0-9_]{4,31}$/;
export const LICENCIA_REGEX = /^\d{6,10}$/;

const contactoSchema = z
  .string()
  .trim()
  .refine(
    (v) => TELEFONO_REGEX.test(v) || TELEGRAM_REGEX.test(v),
    "Indica un WhatsApp +58 seguido de 10 dígitos o un usuario de Telegram (@usuario).",
  );

export const companySchema = z.object({
  name: z.string().trim().min(1, "Indica el nombre de la empresa."),
  rif: z
    .string()
    .trim()
    .regex(RIF_REGEX, "El RIF tiene la forma J-12345678-9 (J o G, 8 dígitos, guion, 1 dígito)."),
  email: z.string().email("Revisa el correo."),
  contact: contactoSchema,
  sites: z.array(siteSchema).min(1, "Agrega al menos una ubicación."),
});
export const driverSchema = z.object({
  name: z.string().trim().min(1, "Indica tu nombre."),
  cedula: z
    .string()
    .trim()
    .regex(CEDULA_REGEX, "La cédula tiene la forma V-12345678 (V o E, de 6 a 8 dígitos)."),
  email: z.string().email("Revisa el correo."),
  contact: contactoSchema,
  license: z.string().trim().regex(LICENCIA_REGEX, "La licencia tiene de 6 a 10 números."),
  vehicle: z.string().trim().min(1, "Indica el vehículo."),
  plate: z.string().trim().min(1, "Indica la placa."),
  maxKg: z.coerce.number().positive("La carga máxima debe ser mayor que cero."),
  cargo: z.string().trim().min(1, "Indica qué puedes transportar."),
  zone: z.string().trim().min(1, "Indica tu zona de operación."),
  basePoint: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
});
