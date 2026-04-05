import { constants as fsConstants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AdapterExecutionContext, ServerAdapterModule } from "./types.js";
import {
  execute as claudeExecute,
  listClaudeSkills,
  syncClaudeSkills,
  testEnvironment as claudeTestEnvironment,
  sessionCodec as claudeSessionCodec,
} from "@paperclipai/adapter-claude-local/server";
import { agentConfigurationDoc as claudeAgentConfigurationDoc, models as claudeModels } from "@paperclipai/adapter-claude-local";
import {
  execute as codexExecute,
  listCodexSkills,
  syncCodexSkills,
  testEnvironment as codexTestEnvironment,
  sessionCodec as codexSessionCodec,
} from "@paperclipai/adapter-codex-local/server";
import { agentConfigurationDoc as codexAgentConfigurationDoc, models as codexModels } from "@paperclipai/adapter-codex-local";
import {
  execute as cursorExecute,
  listCursorSkills,
  syncCursorSkills,
  testEnvironment as cursorTestEnvironment,
  sessionCodec as cursorSessionCodec,
} from "@paperclipai/adapter-cursor-local/server";
import { agentConfigurationDoc as cursorAgentConfigurationDoc, models as cursorModels } from "@paperclipai/adapter-cursor-local";
import {
  execute as geminiExecute,
  listGeminiSkills,
  syncGeminiSkills,
  testEnvironment as geminiTestEnvironment,
  sessionCodec as geminiSessionCodec,
} from "@paperclipai/adapter-gemini-local/server";
import { agentConfigurationDoc as geminiAgentConfigurationDoc, models as geminiModels } from "@paperclipai/adapter-gemini-local";
import {
  execute as openCodeExecute,
  listOpenCodeSkills,
  syncOpenCodeSkills,
  testEnvironment as openCodeTestEnvironment,
  sessionCodec as openCodeSessionCodec,
  listOpenCodeModels,
} from "@paperclipai/adapter-opencode-local/server";
import {
  agentConfigurationDoc as openCodeAgentConfigurationDoc,
  models as openCodeModels,
} from "@paperclipai/adapter-opencode-local";
import {
  execute as openclawGatewayExecute,
  testEnvironment as openclawGatewayTestEnvironment,
} from "@paperclipai/adapter-openclaw-gateway/server";
import {
  agentConfigurationDoc as openclawGatewayAgentConfigurationDoc,
  models as openclawGatewayModels,
} from "@paperclipai/adapter-openclaw-gateway";
import { listClaudeModels } from "./claude-models.js";
import { listCodexModels } from "./codex-models.js";
import { listCursorModels } from "./cursor-models.js";
import {
  execute as piExecute,
  listPiSkills,
  syncPiSkills,
  testEnvironment as piTestEnvironment,
  sessionCodec as piSessionCodec,
  listPiModels,
} from "@paperclipai/adapter-pi-local/server";
import {
  agentConfigurationDoc as piAgentConfigurationDoc,
} from "@paperclipai/adapter-pi-local";
import {
  execute as lmStudioExecute,
  testEnvironment as lmStudioTestEnvironment,
  sessionCodec as lmStudioSessionCodec,
  listLmStudioModels,
} from "@paperclipai/adapter-lmstudio-direct/server";
import {
  agentConfigurationDoc as lmStudioAgentConfigurationDoc,
  models as lmStudioModels,
} from "@paperclipai/adapter-lmstudio-direct";
import {
  execute as hermesExecute,
  testEnvironment as hermesTestEnvironment,
  sessionCodec as hermesSessionCodec,
  listSkills as hermesListSkills,
  syncSkills as hermesSyncSkills,
  detectModel as detectModelFromHermes,
} from "hermes-paperclip-adapter/server";
import { agentConfigurationDoc as hermesAgentConfigurationDoc, models as hermesModels } from "hermes-paperclip-adapter";
import { processAdapter } from "./process/index.js";
import { httpAdapter } from "./http/index.js";

const claudeLocalAdapter: ServerAdapterModule = {
  type: "claude_local",
  execute: claudeExecute,
  testEnvironment: claudeTestEnvironment,
  listSkills: listClaudeSkills,
  syncSkills: syncClaudeSkills,
  sessionCodec: claudeSessionCodec,
  models: claudeModels,
  listModels: listClaudeModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: claudeAgentConfigurationDoc,
};

const codexLocalAdapter: ServerAdapterModule = {
  type: "codex_local",
  execute: codexExecute,
  testEnvironment: codexTestEnvironment,
  listSkills: listCodexSkills,
  syncSkills: syncCodexSkills,
  sessionCodec: codexSessionCodec,
  models: codexModels,
  listModels: listCodexModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: codexAgentConfigurationDoc,
};

const cursorLocalAdapter: ServerAdapterModule = {
  type: "cursor",
  execute: cursorExecute,
  testEnvironment: cursorTestEnvironment,
  listSkills: listCursorSkills,
  syncSkills: syncCursorSkills,
  sessionCodec: cursorSessionCodec,
  models: cursorModels,
  listModels: listCursorModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: cursorAgentConfigurationDoc,
};

const geminiLocalAdapter: ServerAdapterModule = {
  type: "gemini_local",
  execute: geminiExecute,
  testEnvironment: geminiTestEnvironment,
  listSkills: listGeminiSkills,
  syncSkills: syncGeminiSkills,
  sessionCodec: geminiSessionCodec,
  models: geminiModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: geminiAgentConfigurationDoc,
};

const openclawGatewayAdapter: ServerAdapterModule = {
  type: "openclaw_gateway",
  execute: openclawGatewayExecute,
  testEnvironment: openclawGatewayTestEnvironment,
  models: openclawGatewayModels,
  supportsLocalAgentJwt: false,
  agentConfigurationDoc: openclawGatewayAgentConfigurationDoc,
};

const openCodeLocalAdapter: ServerAdapterModule = {
  type: "opencode_local",
  execute: openCodeExecute,
  testEnvironment: openCodeTestEnvironment,
  listSkills: listOpenCodeSkills,
  syncSkills: syncOpenCodeSkills,
  sessionCodec: openCodeSessionCodec,
  models: openCodeModels,
  listModels: listOpenCodeModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: openCodeAgentConfigurationDoc,
};

const piLocalAdapter: ServerAdapterModule = {
  type: "pi_local",
  execute: piExecute,
  testEnvironment: piTestEnvironment,
  listSkills: listPiSkills,
  syncSkills: syncPiSkills,
  sessionCodec: piSessionCodec,
  models: [],
  listModels: listPiModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: piAgentConfigurationDoc,
};

const lmStudioDirectAdapter: ServerAdapterModule = {
  type: "lmstudio_direct",
  execute: lmStudioExecute,
  testEnvironment: lmStudioTestEnvironment,
  sessionCodec: lmStudioSessionCodec,
  models: lmStudioModels,
  listModels: listLmStudioModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: lmStudioAgentConfigurationDoc,
};

type HermesConfigSnapshot = {
  model: string;
  baseUrl: string;
  apiKey: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function applyResolvedHermesRuntimeConfig(
  ctx: AdapterExecutionContext,
): AdapterExecutionContext {
  const runtimeConfig = asRecord(ctx.config);
  if (Object.keys(runtimeConfig).length === 0) return ctx;

  const adapterConfig = asRecord(ctx.agent.adapterConfig);
  const mergedEnv = {
    ...asRecord(adapterConfig.env),
    ...asRecord(runtimeConfig.env),
  };
  const mergedAdapterConfig: Record<string, unknown> = {
    ...adapterConfig,
    ...runtimeConfig,
  };

  if (Object.keys(mergedEnv).length > 0) {
    mergedAdapterConfig.env = mergedEnv;
  } else {
    delete mergedAdapterConfig.env;
  }

  return {
    ...ctx,
    agent: {
      ...ctx.agent,
      adapterConfig: mergedAdapterConfig,
    },
  };
}

async function isExecutableFile(candidate: string): Promise<boolean> {
  try {
    await access(candidate, process.platform === "win32" ? fsConstants.F_OK : fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export async function resolveHermesCommandFromKnownLocations(
  homeDir: string = homedir(),
): Promise<string | null> {
  if (!homeDir) return null;

  const candidates = [
    join(homeDir, ".local", "bin", "hermes"),
    join(homeDir, ".local", "bin-wrappers", "hermes"),
  ];

  for (const candidate of candidates) {
    if (await isExecutableFile(candidate)) return candidate;
  }

  return null;
}

export async function injectResolvedHermesCommand(
  ctx: AdapterExecutionContext,
  homeDir: string = homedir(),
): Promise<AdapterExecutionContext> {
  const adapterConfig = asRecord(ctx.agent.adapterConfig);
  if (readNonEmptyString(adapterConfig.hermesCommand)) {
    return ctx;
  }

  const hermesCommand = await resolveHermesCommandFromKnownLocations(homeDir);
  if (!hermesCommand) {
    return ctx;
  }

  const nextAdapterConfig = { ...adapterConfig, hermesCommand };
  return {
    ...ctx,
    agent: {
      ...ctx.agent,
      adapterConfig: nextAdapterConfig,
    },
    config: {
      ...ctx.config,
      hermesCommand,
    },
  };
}

export async function prepareHermesExecutionContext(
  ctx: AdapterExecutionContext,
  homeDir: string = homedir(),
): Promise<AdapterExecutionContext> {
  return injectResolvedHermesCommand(applyResolvedHermesRuntimeConfig(ctx), homeDir);
}

async function readHermesModelConfig(): Promise<HermesConfigSnapshot | null> {
  const filePath = join(homedir(), ".hermes", "config.yaml");
  let content = "";
  try {
    content = await readFile(filePath, "utf-8");
  } catch {
    return null;
  }

  const lines = content.split("\n");
  let model = "";
  let baseUrl = "";
  let apiKey = "";
  let inModelSection = false;

  for (const line of lines) {
    const trimmed = line.trimEnd();
    const indent = line.length - line.trimStart().length;

    if (/^model:\s*$/.test(trimmed) && indent === 0) {
      inModelSection = true;
      continue;
    }

    if (inModelSection && indent === 0 && trimmed && !trimmed.startsWith("#")) {
      inModelSection = false;
    }

    if (!inModelSection) continue;

    const match = trimmed.match(/^\s*(\w+)\s*:\s*(.+)$/);
    if (!match) continue;

    const key = match[1];
    const value = match[2].trim().replace(/#.*$/, "").trim().replace(/^['"]|['"]$/g, "");

    if (key === "default") model = value;
    if (key === "base_url") baseUrl = value;
    if (key === "api_key") apiKey = value;
  }

  if (!model && !baseUrl && !apiKey) return null;
  return { model, baseUrl, apiKey };
}

async function listHermesModels(): Promise<{ id: string; label: string }[]> {
  const config = await readHermesModelConfig().catch(() => null);
  const detected = await detectModelFromHermes().catch(() => null);
  const configuredModel = (config?.model || detected?.model || "").trim();
  const configuredBaseUrl = (config?.baseUrl || detected?.baseUrl || "").trim();
  const configuredApiKey = config?.apiKey?.trim() || "";
  const modelsUrl = `${(configuredBaseUrl || "http://localhost:1234/v1").replace(/\/+$/, "")}/models`;

  try {
    const res = await fetch(modelsUrl, {
      headers: configuredApiKey ? { Authorization: `Bearer ${configuredApiKey}` } : undefined,
    });
    if (!res.ok) {
      return configuredModel ? [{ id: configuredModel, label: configuredModel }] : [];
    }
    const data = (await res.json()) as { data: Array<{ id: string }> };
    const models = (data.data || [])
      .filter((m) => !m.id.includes("embedding"))
      .map((m) => ({ id: m.id, label: m.id }));
    if (models.length > 0) return models;
    return configuredModel ? [{ id: configuredModel, label: configuredModel }] : [];
  } catch {
    return configuredModel ? [{ id: configuredModel, label: configuredModel }] : [];
  }
}

const hermesLocalAdapter: ServerAdapterModule = {
  type: "hermes_local",
  execute: async (ctx) => hermesExecute(await prepareHermesExecutionContext(ctx)),
  testEnvironment: hermesTestEnvironment,
  sessionCodec: hermesSessionCodec,
  listSkills: hermesListSkills,
  syncSkills: hermesSyncSkills,
  models: hermesModels,
  listModels: listHermesModels,
  supportsLocalAgentJwt: true,
  agentConfigurationDoc: hermesAgentConfigurationDoc,
  detectModel: () => detectModelFromHermes(),
};

const adaptersByType = new Map<string, ServerAdapterModule>(
  [
    claudeLocalAdapter,
    codexLocalAdapter,
    openCodeLocalAdapter,
    piLocalAdapter,
    lmStudioDirectAdapter,
    cursorLocalAdapter,
    geminiLocalAdapter,
    openclawGatewayAdapter,
    hermesLocalAdapter,
    processAdapter,
    httpAdapter,
  ].map((a) => [a.type, a]),
);

export function getServerAdapter(type: string): ServerAdapterModule {
  const adapter = adaptersByType.get(type);
  if (!adapter) {
    // Fall back to process adapter for unknown types
    return processAdapter;
  }
  return adapter;
}

export async function listAdapterModels(type: string): Promise<{ id: string; label: string }[]> {
  const adapter = adaptersByType.get(type);
  if (!adapter) return [];
  if (adapter.listModels) {
    const discovered = await adapter.listModels();
    if (discovered.length > 0) return discovered;
  }
  return adapter.models ?? [];
}

export function listServerAdapters(): ServerAdapterModule[] {
  return Array.from(adaptersByType.values());
}

export async function detectAdapterModel(
  type: string,
): Promise<{ model: string; provider: string; source: string } | null> {
  const adapter = adaptersByType.get(type);
  if (!adapter?.detectModel) return null;
  const detected = await adapter.detectModel();
  return detected ? { model: detected.model, provider: detected.provider, source: detected.source } : null;
}

export function findServerAdapter(type: string): ServerAdapterModule | null {
  return adaptersByType.get(type) ?? null;
}
