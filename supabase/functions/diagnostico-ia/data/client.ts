/**
 * Cliente de Supabase con service_role. Solo lo usan los repositorios.
 */

import { createClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config.ts";

export type ClienteSupabase = ReturnType<typeof createClient>;

export function crearClienteSupabase(config: AppConfig): ClienteSupabase {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error(
      "Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno.",
    );
  }

  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
