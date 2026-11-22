/**
 * Activo VE - Punto de entrada de la Edge Function de diagnostico y matching.
 *
 * Este archivo solo compone la capa HTTP. La logica vive en:
 *   ai/       -> prompt, cliente Gemini y normalizacion del diagnostico
 *   core/     -> matching deterministico y economia
 *   data/     -> ordenes, candidatos y persistencia
 *   services/ -> orquestacion del caso de uso
 *   shared/   -> HTTP, texto y utilidades comunes
 *
 * POST /functions/v1/diagnostico-ia
 *   { "orden_id": "<uuid>" }
 *   { "codigo_orden": "ORD-VAL-001" }
 *   { "descripcion_falla": "..." }  // analisis ad-hoc sin persistir
 */

import { cargarConfig } from "./config.ts";
import { crearClienteSupabase } from "./data/index.ts";
import { procesarDiagnostico } from "./services/index.ts";
import {
  crearCorsHeaders,
  HttpError,
  leerJson,
  responder,
} from "./shared/index.ts";

const config = cargarConfig();
const cors = crearCorsHeaders(config.allowedOrigin);

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...cors } });
  }

  if (request.method === "GET") {
    return responder(
      200,
      {
        ok: true,
        servicio: "diagnostico-ia",
        proveedor_ia: "gemini",
        gemini_configurado: Boolean(config.geminiApiKey),
        modelo_gemini: config.geminiModel,
        uso: "POST con orden_id, codigo_orden o descripcion_falla.",
      },
      cors,
    );
  }

  if (request.method !== "POST") {
    return responder(
      405,
      {
        ok: false,
        error: "metodo_no_permitido",
        message: "Usa POST.",
      },
      cors,
    );
  }

  if (
    config.demoApiToken &&
    request.headers.get("x-demo-token") !== config.demoApiToken
  ) {
    return responder(
      401,
      {
        ok: false,
        error: "no_autorizado",
        message: "Falta o es invalido el header x-demo-token.",
      },
      cors,
    );
  }

  try {
    const body = await leerJson(request);
    const client = crearClienteSupabase(config);
    const resultado = await procesarDiagnostico(body, { client, config });

    return responder(200, resultado, cors);
  } catch (error) {
    if (error instanceof HttpError) {
      return responder(
        error.status,
        {
          ok: false,
          error: "solicitud_invalida",
          message: error.message,
        },
        cors,
      );
    }

    const mensaje = error instanceof Error ? error.message : String(error);
    console.error("[diagnostico-ia] Error no controlado:", mensaje);

    return responder(
      500,
      {
        ok: false,
        error: "error_interno",
        message:
          "No se pudo procesar la orden. Revisa los logs de la Edge Function.",
      },
      cors,
    );
  }
});
