import type { AdapterSessionCodec } from "@paperclipai/adapter-utils";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Session codec for the lmstudio_direct adapter.
 *
 * Sessions are stored as JSON files containing the messages array, enabling
 * conversation continuity across heartbeats. The sessionId is a unique
 * identifier pointing to the saved file. The messages can be loaded on
 * resume to give the model prior context.
 */
export const sessionCodec: AdapterSessionCodec = {
  deserialize(raw: unknown) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const record = raw as Record<string, unknown>;
    const sessionId = readNonEmptyString(record.sessionId) ?? readNonEmptyString(record.session_id);
    if (!sessionId) return null;
    const cwd =
      readNonEmptyString(record.cwd) ??
      readNonEmptyString(record.workdir) ??
      readNonEmptyString(record.folder);
    const workspaceId = readNonEmptyString(record.workspaceId) ?? readNonEmptyString(record.workspace_id);
    const messagesFile = readNonEmptyString(record.messagesFile);
    return {
      sessionId,
      ...(cwd ? { cwd } : {}),
      ...(workspaceId ? { workspaceId } : {}),
      ...(messagesFile ? { messagesFile } : {}),
    };
  },
  serialize(params: Record<string, unknown> | null) {
    if (!params) return null;
    const sessionId = readNonEmptyString(params.sessionId) ?? readNonEmptyString(params.session_id);
    if (!sessionId) return null;
    const cwd =
      readNonEmptyString(params.cwd) ??
      readNonEmptyString(params.workdir) ??
      readNonEmptyString(params.folder);
    const workspaceId = readNonEmptyString(params.workspaceId) ?? readNonEmptyString(params.workspace_id);
    const messagesFile = readNonEmptyString(params.messagesFile);
    return {
      sessionId,
      ...(cwd ? { cwd } : {}),
      ...(workspaceId ? { workspaceId } : {}),
      ...(messagesFile ? { messagesFile } : {}),
    };
  },
  getDisplayId(params: Record<string, unknown> | null) {
    if (!params) return null;
    return readNonEmptyString(params.sessionId) ?? readNonEmptyString(params.session_id);
  },
};

// ---------------------------------------------------------------------------
// Message persistence
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

const SESSION_DIR = path.join(os.tmpdir(), "paperclip-lmstudio-sessions");

async function ensureSessionDir(): Promise<void> {
  await fs.mkdir(SESSION_DIR, { recursive: true });
}

function sessionFilePath(sessionId: string): string {
  // Sanitize sessionId to prevent directory traversal
  const safe = sessionId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(SESSION_DIR, `${safe}.json`);
}

export async function saveMessages(
  sessionId: string,
  messages: ChatMessage[],
): Promise<string> {
  await ensureSessionDir();
  const filePath = sessionFilePath(sessionId);
  await fs.writeFile(filePath, JSON.stringify(messages), "utf-8");
  return filePath;
}

export async function loadMessages(sessionId: string): Promise<ChatMessage[] | null> {
  try {
    const filePath = sessionFilePath(sessionId);
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content) as ChatMessage[];
  } catch {
    return null;
  }
}

export function generateSessionId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `lms-${ts}-${rand}`;
}
