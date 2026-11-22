/**
 * Búsqueda de proveedores con criterios propuestos por la IA.
 *
 * 1. Gemini lee el problema y propone criterios (palabras clave, tipo, precio y distancia).
 * 2. La base de datos (buscar_proveedores) aplica los filtros y calcula relevancia.
 * 3. Gemini evalúa los resultados y señala la mejor opción con su motivo.
 *
 * Si Gemini no responde, la búsqueda sigue funcionando con reglas simples.
 */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });

interface Criterios {
  palabras_clave: string[];
  tipo: "stock" | "fabricacion" | "ambos";
  precio_maximo_usd: number | null;
  distancia_maxima_km: number | null;
  orden: "relevancia" | "precio" | "cercania";
  fuera_de_catalogo: boolean;
}

interface Resultado {
  tipo: string;
  taller_id: string;
  inventario_id: string | null;
  nombre: string;
  zona: string;
  producto: string | null;
  descripcion: string | null;
  categoria: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_usd: number;
  tiempo_hrs: number | null;
  distancia_km: number | null;
  coincidencias: number;
  relevancia: number;
}

const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.1-flash-lite";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

async function gemini(prompt: string, schema: Record<string, unknown>): Promise<unknown | null> {
  if (!GEMINI_KEY) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 900,
            responseMimeType: "application/json",
            responseSchema: schema,
          },
        }),
        signal: AbortSignal.timeout(18000),
      },
    );
    if (!res.ok) {
      console.error("[buscar-proveedores] Gemini", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const payload = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    console.error(
      "[buscar-proveedores] fallo Gemini",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

function criteriosPorReglas(consulta: string): Criterios {
  const palabras = consulta
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4)
    .slice(0, 8);
  return {
    palabras_clave: palabras,
    tipo: "ambos",
    precio_maximo_usd: null,
    distancia_maxima_km: null,
    orden: "relevancia",
    fuera_de_catalogo: false,
  };
}

function limpiarCriterios(raw: unknown, consulta: string): Criterios {
  const base = criteriosPorReglas(consulta);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const palabras = Array.isArray(r.palabras_clave)
    ? r.palabras_clave
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.toLowerCase().trim())
        .filter((p) => p.length >= 3)
        .slice(0, 10)
    : [];
  const tipo = r.tipo === "stock" || r.tipo === "fabricacion" ? r.tipo : "ambos";
  const orden = r.orden === "precio" || r.orden === "cercania" ? r.orden : "relevancia";
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  return {
    palabras_clave: palabras.length ? palabras : base.palabras_clave,
    tipo,
    precio_maximo_usd: num(r.precio_maximo_usd),
    distancia_maxima_km: num(r.distancia_maxima_km),
    orden,
    fuera_de_catalogo: r.fuera_de_catalogo === true,
  };
}

async function buscarEnBase(criterios: Criterios, lat: number, lng: number): Promise<Resultado[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/buscar_proveedores`, {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_consulta: criterios.palabras_clave.join(" "),
      p_planta_lat: lat,
      p_planta_lng: lng,
      p_limite: 20,
      p_tipo: criterios.tipo,
      p_precio_max: criterios.precio_maximo_usd,
      p_distancia_max: criterios.distancia_maxima_km,
    }),
  });
  if (!res.ok) throw new Error(`buscar_proveedores: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as Resultado[];
}

function ordenar(rows: Resultado[], orden: Criterios["orden"]): Resultado[] {
  const copia = [...rows];
  if (orden === "precio") copia.sort((a, b) => a.precio_usd - b.precio_usd);
  if (orden === "cercania") {
    copia.sort((a, b) => (a.distancia_km ?? 1e9) - (b.distancia_km ?? 1e9));
  }
  return copia;
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json(405, { ok: false, message: "Usa POST." });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json(400, { ok: false, message: "Envía el cuerpo en JSON." });
  }

  const consulta = typeof body.consulta === "string" ? body.consulta.trim() : "";
  const lat = Number(body.planta_latitud);
  const lng = Number(body.planta_longitud);
  if (consulta.length < 3) {
    return json(400, {
      ok: false,
      message: "Describe el repuesto o la falla con al menos 3 letras.",
    });
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return json(400, { ok: false, message: "Marca la ubicación de entrega en el mapa." });
  }

  const schema = {
    type: "OBJECT",
    properties: {
      palabras_clave: { type: "ARRAY", items: { type: "STRING" } },
      tipo: { type: "STRING", enum: ["stock", "fabricacion", "ambos"] },
      precio_maximo_usd: { type: "NUMBER", nullable: true },
      distancia_maxima_km: { type: "NUMBER", nullable: true },
      orden: { type: "STRING", enum: ["relevancia", "precio", "cercania"] },
      fuera_de_catalogo: { type: "BOOLEAN" },
    },
    required: ["palabras_clave", "tipo", "orden", "fuera_de_catalogo"],
  };

  const criteriosRaw = await gemini(
    [
      "Eres analista de compras industriales en el corredor Puerto Cabello – Valencia – Caracas.",
      "Lee el problema de la planta y propone criterios para buscar proveedores.",
      "El catálogo es industrial: maquinaria, piezas mecánicas, metalmecánica, rodamientos, aceros y fabricación.",
      "Si el problema es de otra área (electrónica, informática, almacenamiento, redes, software, electrodomésticos), marca fuera_de_catalogo=true y devuelve palabras_clave vacías.",
      "Nunca conviertas un problema de otra área en piezas mecánicas: un RAID, un servidor o una tarjeta electrónica no es maquinaria industrial.",
      "Para piezas industriales devuelve palabras clave técnicas (pieza, material, proceso, categoría) que aparezcan en el catálogo.",
      "tipo: usa 'ambos' por defecto para que la planta compare inventario y fabricación.",
      "Usa 'stock' solo si el texto pide explícitamente una pieza ya disponible, y 'fabricacion' solo si pide explícitamente fabricar a medida.",
      "precio_maximo_usd y distancia_maxima_km solo si el texto los pide; si no, null.",
      "orden: 'precio' si pide lo más económico, 'cercania' si pide lo más cercano, si no 'relevancia'.",
      `Problema: """${consulta}"""`,
    ].join("\n"),
    schema,
  );
  const criterios = limpiarCriterios(criteriosRaw, consulta);

  if (criterios.fuera_de_catalogo) {
    return json(200, {
      ok: true,
      origen: "gemini",
      criterios,
      resultados: [],
      mejor: null,
      mensaje:
        "Esta consulta no corresponde al catálogo industrial de la plataforma (maquinaria, piezas y fabricación). No encontramos proveedores para ella.",
    });
  }

  let resultados: Resultado[];
  try {
    resultados = ordenar(await buscarEnBase(criterios, lat, lng), criterios.orden);
  } catch (error) {
    return json(500, {
      ok: false,
      message: error instanceof Error ? error.message : "No se pudo consultar proveedores.",
    });
  }

  let mejor: { indice: number; razon: string } = {
    indice: 0,
    razon: "Mejor coincidencia con el problema, con buena cercanía y precio.",
  };
  let origen: "gemini" | "reglas" = "reglas";

  if (resultados.length > 0) {
    const listado = resultados.slice(0, 12).map((r, i) => ({
      indice: i,
      tipo: r.tipo === "stock" ? "en inventario" : "fabricación",
      proveedor: r.nombre,
      producto: r.producto,
      categoria: r.categoria,
      unidad: r.unidad,
      precio_usd: r.precio_usd,
      tiempo_hrs: r.tiempo_hrs,
      distancia_km: r.distancia_km,
      coincidencias: r.coincidencias,
    }));
    const evaluacion = (await gemini(
      [
        "Eres analista de compras. Elige la mejor opción para la planta usando solo los datos entregados.",
        "No inventes proveedores ni precios. Considera coincidencia con el problema, tiempo, precio y distancia.",
        "Devuelve el índice elegido y una razón breve en español para la planta, sin datos personales.",
        `Problema: """${consulta}"""`,
        `Opciones: ${JSON.stringify(listado)}`,
      ].join("\n"),
      {
        type: "OBJECT",
        properties: {
          indice: { type: "INTEGER" },
          razon: { type: "STRING" },
        },
        required: ["indice", "razon"],
      },
    )) as { indice?: unknown; razon?: unknown } | null;

    if (
      evaluacion &&
      typeof evaluacion.indice === "number" &&
      evaluacion.indice >= 0 &&
      evaluacion.indice < listado.length &&
      typeof evaluacion.razon === "string"
    ) {
      mejor = { indice: evaluacion.indice, razon: evaluacion.razon.slice(0, 400) };
      origen = "gemini";
    }
  }

  if (resultados.length === 0) {
    return json(200, {
      ok: true,
      origen: "reglas",
      criterios,
      resultados: [],
      mejor: null,
      mensaje:
        "No encontramos proveedores con coincidencias para esta consulta. Describe la pieza, el material o el proceso con más detalle.",
    });
  }

  return json(200, {
    ok: true,
    origen,
    criterios,
    resultados,
    mejor: mejor,
  });
});
