import type { AdapterModel } from "./types.js";
import { models as claudeFallbackModels } from "@paperclipai/adapter-claude-local";

const LOCAL_MODELS_TIMEOUT_MS = 5_000;
const LOCAL_MODELS_CACHE_TTL_MS = 60_000;

let cached: { expiresAt: number; models: AdapterModel[] } | null = null;

function dedupeModels(models: AdapterModel[]): AdapterModel[] {
  const seen = new Set<string>();
  const deduped: AdapterModel[] = [];
  for (const model of models) {
    const id = model.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push({ id, label: model.label.trim() || id });
  }
  return deduped;
}

function mergedWithFallback(models: AdapterModel[]): AdapterModel[] {
  return dedupeModels([
    ...models,
    ...claudeFallbackModels,
  ]).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true, sensitivity: "base" }));
}

/**
 * Returns the /v1/models URL only when ANTHROPIC_BASE_URL points to a local
 * server (localhost or 127.0.0.1). Returns null for remote endpoints to avoid
 * querying Anthropic's production API for model listings.
 */
function resolveLocalModelEndpoint(): string | null {
  const baseUrl = process.env.ANTHROPIC_BASE_URL?.trim();
  if (!baseUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
    return null;
  }

  // Strip trailing slash before appending path
  return `${baseUrl.replace(/\/+$/, "")}/v1/models`;
}

async function fetchLocalModels(endpoint: string): Promise<AdapterModel[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOCAL_MODELS_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      signal: controller.signal,
    });
    if (!response.ok) return [];

    const payload = (await response.json()) as { data?: unknown };
    const data = Array.isArray(payload.data) ? payload.data : [];
    const models: AdapterModel[] = [];
    for (const item of data) {
      if (typeof item !== "object" || item === null) continue;
      const id = (item as { id?: unknown }).id;
      if (typeof id !== "string" || id.trim().length === 0) continue;
      // Filter out embedding models
      if (id.toLowerCase().includes("embed")) continue;
      models.push({ id, label: id });
    }
    return dedupeModels(models);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function listClaudeModels(): Promise<AdapterModel[]> {
  const fallback = dedupeModels(claudeFallbackModels);
  const endpoint = resolveLocalModelEndpoint();
  if (!endpoint) return fallback;

  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.models;
  }

  const fetched = await fetchLocalModels(endpoint);
  if (fetched.length > 0) {
    const merged = mergedWithFallback(fetched);
    cached = {
      expiresAt: now + LOCAL_MODELS_CACHE_TTL_MS,
      models: merged,
    };
    return merged;
  }

  // Serve stale cache if the fetch failed but we had prior results
  if (cached && cached.models.length > 0) {
    return cached.models;
  }

  return fallback;
}

export function resetClaudeModelsCacheForTests() {
  cached = null;
}
