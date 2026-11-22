/**
 * Conexión con el backend (Supabase): cliente JS, URL de Edge Functions y claves públicas.
 * Lee VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY del archivo .env (no se sube al repositorio).
 * Si faltan, `isSupabaseConfigured` es false y las vistas muestran un aviso en lugar de datos.
 * Solo se usa la clave anon/publishable: nunca la service_role en el navegador.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const envUrl = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const envAnon = import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined;
const envFn = import.meta.env["VITE_SUPABASE_FUNCTION_URL"] as string | undefined;

/** true cuando hay URL + anon key en el entorno. La app funciona igual con seed si es false. */
export const isSupabaseConfigured: boolean = Boolean(envUrl && envAnon);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  client ??= createClient(envUrl!, envAnon!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

/** URL de una Edge Function (por defecto se arma desde VITE_SUPABASE_URL). */
export function functionUrl(name: string): string | null {
  if (envFn) return `${envFn.replace(/\/+$/, "")}/${name}`;
  if (envUrl) return `${envUrl.replace(/\/+$/, "")}/functions/v1/${name}`;
  return null;
}

export function anonKey(): string | null {
  return envAnon ?? null;
}
