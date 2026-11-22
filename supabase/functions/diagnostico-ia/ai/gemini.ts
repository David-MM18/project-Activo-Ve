/**
 * Cliente HTTP de Gemini. No conoce Reglas de negocio ni Supabase.
 */

import type { AppConfig } from "../config.ts";
import { fetchConTimeout } from "../shared/index.ts";
import type { ResultadoIA } from "../types.ts";
import { esquemaGemini, SYSTEM_PROMPT } from "./prompt.ts";

interface GeminiPart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
}

function parsearJson(textoRespuesta: string): Record<string, unknown> {
  const inicio = textoRespuesta.indexOf("{");
  const fin = textoRespuesta.lastIndexOf("}");

  if (inicio === -1 || fin === -1 || fin <= inicio) {
    throw new Error("Gemini no devolvio un objeto JSON valido.");
  }

  return JSON.parse(textoRespuesta.slice(inicio, fin + 1));
}

async function llamarGemini(
  prompt: string,
  config: AppConfig,
): Promise<ResultadoIA> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${
    encodeURIComponent(config.geminiModel)
  }:generateContent`;

  const response = await fetchConTimeout(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.geminiApiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 1800,
          responseMimeType: "application/json",
          responseSchema: esquemaGemini(),
        },
      }),
    },
    config.iaTimeoutMs,
  );

  if (!response.ok) {
    const detalle = (await response.text()).slice(0, 300);
    throw new Error(`Gemini respondio ${response.status}: ${detalle}`);
  }

  const payload = await response.json() as GeminiResponse;
  const textoRespuesta = payload.candidates?.[0]?.content?.parts
    ?.map((parte) => parte.text ?? "")
    .join("") ?? "";

  if (!textoRespuesta.trim()) {
    throw new Error("Gemini devolvio una respuesta vacia.");
  }

  return {
    datos: parsearJson(textoRespuesta),
    modelo: config.geminiModel,
  };
}

/**
 * Devuelve null cuando no hay API key o Gemini falla. La capa de servicio
 * decide usar el matching heuristico; nunca bloquea el demo.
 */
export async function generarDiagnosticoConGemini(
  prompt: string,
  config: AppConfig,
): Promise<ResultadoIA | null> {
  if (!config.geminiApiKey) {
    console.warn(
      "[diagnostico-ia] GEMINI_API_KEY no configurada; se usara matching heuristico.",
    );
    return null;
  }

  try {
    return await llamarGemini(prompt, config);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    console.error("[diagnostico-ia] Fallo Gemini:", mensaje);
    return null;
  }
}
