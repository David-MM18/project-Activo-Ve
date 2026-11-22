/**
 * Lectura centralizada del entorno. Solo este modulo conoce los nombres de
 * las variables; el resto de la aplicacion recibe un AppConfig.
 */

export interface AppConfig {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  geminiApiKey: string;
  geminiModel: string;
  demoApiToken: string;
  allowedOrigin: string;
  iaTimeoutMs: number;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_IA_TIMEOUT_MS = 18_000;

function leerTimeout(): number {
  const valor = Number(Deno.env.get("IA_TIMEOUT_MS") ?? DEFAULT_IA_TIMEOUT_MS);
  return Number.isFinite(valor) && valor > 0 ? valor : DEFAULT_IA_TIMEOUT_MS;
}

export function cargarConfig(): AppConfig {
  return {
    supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
    supabaseServiceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    geminiApiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
    geminiModel: Deno.env.get("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL,
    demoApiToken: Deno.env.get("DEMO_API_TOKEN") ?? "",
    allowedOrigin: Deno.env.get("ALLOWED_ORIGIN") ?? "*",
    iaTimeoutMs: leerTimeout(),
  };
}
