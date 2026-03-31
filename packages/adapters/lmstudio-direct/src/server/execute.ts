import path from "node:path";
import type {
  AdapterExecutionContext,
  AdapterExecutionResult,
  AdapterEnvironmentTestContext,
  AdapterEnvironmentTestResult,
  AdapterEnvironmentCheck,
} from "@paperclipai/adapter-utils";
import {
  asString,
  asNumber,
  asBoolean,
  parseObject,
  buildPaperclipEnv,
  redactEnvForLogs,
  ensureAbsoluteDirectory,
  renderTemplate,
} from "@paperclipai/adapter-utils/server-utils";
import { buildSystemPrompt } from "./prompt-builder.js";
import { toolDefinitions, executeTool } from "./tools.js";
import {
  type ChatMessage,
  generateSessionId,
  saveMessages,
  loadMessages,
} from "./session.js";
import { checkContextBudget } from "./context-budget.js";
import { LoopDetector, FINGERPRINT_LOOP_THRESHOLD, NO_PROGRESS_THRESHOLD, ENDPOINT_REP_LOOP_THRESHOLD } from "./loop-detector.js";

// ---------------------------------------------------------------------------
// Thinking block extraction
// ---------------------------------------------------------------------------

const THINK_REGEX = /<think>([\s\S]*?)<\/think>/g;

function extractThinking(content: string): { cleaned: string; thinking: string } {
  const thinkBlocks: string[] = [];
  const cleaned = content.replace(THINK_REGEX, (_, block: string) => {
    thinkBlocks.push(block.trim());
    return "";
  });
  return { cleaned: cleaned.trim(), thinking: thinkBlocks.join("\n\n") };
}

// ---------------------------------------------------------------------------
// JSON event emitter (for UI/CLI transcript parsing)
// ---------------------------------------------------------------------------

function emitEvent(
  onLog: (stream: "stdout" | "stderr", chunk: string) => Promise<void>,
  event: Record<string, unknown>,
): void {
  void onLog("stdout", JSON.stringify(event) + "\n");
}

// ---------------------------------------------------------------------------
// Tool result truncation (RELY-02)
// ---------------------------------------------------------------------------

const TOOL_RESULT_MAX_CHARS = 8000;

function truncateToolResult(result: string): string {
  if (result.length <= TOOL_RESULT_MAX_CHARS) return result;

  // D-08: Don't truncate error messages
  if (result.startsWith("Error") || result.startsWith("BLOCKED") || result.startsWith("Failed")) return result;

  // D-06: For JSON arrays, count items before truncating
  const trimmed = result.trimStart();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const truncated = result.slice(0, TOOL_RESULT_MAX_CHARS);
        const sampleKeys = parsed[0] && typeof parsed[0] === "object"
          ? Object.keys(parsed[0]).slice(0, 6).join(", ")
          : "";
        const fieldsHint = sampleKeys ? ` Fields: ${sampleKeys}.` : "";
        return `${parsed.length} items total (showing first ${TOOL_RESULT_MAX_CHARS} chars).${fieldsHint} Use the data below, do not re-fetch.\n${truncated}`;
      }
    } catch {
      // JSON parse failed on large response -- fall through to plain truncation
    }
  }

  // Also check for JSON array after HTTP headers (http_request format: "HTTP 200 OK\nHeaders:...\n\n[...]")
  const bodyStart = result.indexOf("\n\n");
  if (bodyStart > 0 && bodyStart < 500) {
    const body = result.slice(bodyStart + 2).trimStart();
    if (body.startsWith("[")) {
      try {
        const parsed = JSON.parse(body);
        if (Array.isArray(parsed)) {
          const truncated = result.slice(0, TOOL_RESULT_MAX_CHARS);
          const sampleKeys = parsed[0] && typeof parsed[0] === "object"
            ? Object.keys(parsed[0]).slice(0, 6).join(", ")
            : "";
          const fieldsHint = sampleKeys ? ` Fields: ${sampleKeys}.` : "";
          return `${parsed.length} items total (showing first ${TOOL_RESULT_MAX_CHARS} chars).${fieldsHint} Use the data below, do not re-fetch.\n${truncated}`;
        }
      } catch {
        // Fall through
      }
    }
  }

  // D-06: Plain text truncation
  return result.slice(0, TOOL_RESULT_MAX_CHARS) + `\n... [truncated at ${TOOL_RESULT_MAX_CHARS} chars]`;
}

// ---------------------------------------------------------------------------
// Retry wrapper for LM Studio API calls
// ---------------------------------------------------------------------------

const RETRY_STATUS_CODES = new Set([500, 502, 503]);
const MAX_RETRIES = 3;
const BACKOFF_MS = [2000, 4000, 8000];

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  onLog: (stream: "stdout" | "stderr", chunk: string) => Promise<void>,
): Promise<Response> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      // Disable undici's default 300s bodyTimeout -- LM Studio inferences
      // can take >5min for complex prompts. The caller's AbortController
      // handles the real timeout.
      const fetchOpts: Record<string, unknown> = {
        ...init,
        keepaliveTimeout: 0,
        bodyTimeout: 0,
        headersTimeout: 0,
      };
      const res = await fetch(url, fetchOpts as RequestInit);

      // Don't retry client errors (400, 401, 404)
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        return res;
      }

      // Retry on server errors (500, 502, 503)
      if (RETRY_STATUS_CODES.has(res.status)) {
        lastError = new Error(`HTTP ${res.status} ${res.statusText}`);
        if (attempt < MAX_RETRIES - 1) {
          const delay = BACKOFF_MS[attempt]!;
          await onLog("stderr", `[paperclip:lmstudio] Retry ${attempt + 1}/${MAX_RETRIES} after ${res.status} (waiting ${delay}ms)\n`);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
      }

      return res;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const message = lastError.message;
      const isRetryable =
        message.includes("ECONNREFUSED") ||
        message.includes("ECONNRESET") ||
        message.includes("fetch failed") ||
        message.includes("network");

      if (isRetryable && attempt < MAX_RETRIES - 1) {
        const delay = BACKOFF_MS[attempt]!;
        await onLog("stderr", `[paperclip:lmstudio] Retry ${attempt + 1}/${MAX_RETRIES} after ${message} (waiting ${delay}ms)\n`);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }

      throw lastError;
    }
  }

  throw lastError ?? new Error("fetchWithRetry exhausted all attempts");
}

// ---------------------------------------------------------------------------
// LM Studio API types
// ---------------------------------------------------------------------------

interface LmStudioToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface LmStudioChoice {
  message: {
    role: "assistant";
    content: string | null;
    tool_calls?: LmStudioToolCall[];
  };
  finish_reason: string;
}

interface LmStudioResponse {
  id: string;
  model: string;
  choices: LmStudioChoice[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ---------------------------------------------------------------------------
// Fallback tool-call parser (for models that embed tool calls in text)
// ---------------------------------------------------------------------------

function parseToolCallsFromText(text: string): LmStudioToolCall[] | null {
  const patterns = [
    /\{"name"\s*:\s*"([^"]+)"\s*,\s*"arguments"\s*:\s*(\{[\s\S]*?\})\s*\}/g,
    /```json\s*\n?\{"name"\s*:\s*"([^"]+)"\s*,\s*"arguments"\s*:\s*(\{[\s\S]*?\})\s*\}\s*\n?```/g,
  ];

  for (const pattern of patterns) {
    const calls: LmStudioToolCall[] = [];
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const name = match[1]!;
      const args = match[2]!;
      try {
        JSON.parse(args);
        calls.push({
          id: `call_fallback_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "function",
          function: { name, arguments: args },
        });
      } catch {
        // Invalid JSON args, skip
      }
    }
    if (calls.length > 0) return calls;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Safe JSON parse for tool arguments
// ---------------------------------------------------------------------------

interface ParsedArgs {
  args: Record<string, unknown>;
  parseError: boolean;
}

function safeParseArgs(raw: string): ParsedArgs {
  try {
    return { args: JSON.parse(raw) as Record<string, unknown>, parseError: false };
  } catch {
    // If input was non-empty but unparseable, flag it as an error
    if (raw.trim().length > 0) {
      return { args: {}, parseError: true };
    }
    return { args: {}, parseError: false };
  }
}

// ---------------------------------------------------------------------------
// Main execution
// ---------------------------------------------------------------------------

export async function execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult> {
  const { runId, agent, runtime, config, context, onLog, onMeta, authToken } = ctx;

  // --- Parse configuration ---
  const baseUrl = asString(config.baseUrl, "http://localhost:1234");
  const model = asString(config.model, "");
  const maxTurns = asNumber(config.maxTurnsPerRun, 25);
  const temperature = asNumber(config.temperature, 0.7);
  const timeoutSec = asNumber(config.timeoutSec, 120);
  const instructionsFilePath = asString(config.instructionsFilePath, "").trim();
  const promptTemplate = asString(
    config.promptTemplate,
    "You are agent {{agent.id}} ({{agent.name}}). Continue your Paperclip work.",
  );
  const suppressThinking = asBoolean(config.suppressThinking, true);
  const maxContextTokens = asNumber(config.maxContextTokens, 131_072);

  const workspaceContext = parseObject(context.paperclipWorkspace);
  const workspaceCwd = asString(workspaceContext.cwd, "");
  const workspaceId = asString(workspaceContext.workspaceId, "") || null;
  const workspaceRepoUrl = asString(workspaceContext.repoUrl, "") || null;
  const workspaceRepoRef = asString(workspaceContext.repoRef, "") || null;

  const configuredCwd = asString(config.cwd, "");
  const workspaceSource = asString(workspaceContext.source, "");
  const useConfiguredInsteadOfAgentHome = workspaceSource === "agent_home" && configuredCwd.length > 0;
  const effectiveWorkspaceCwd = useConfiguredInsteadOfAgentHome ? "" : workspaceCwd;
  const cwd = effectiveWorkspaceCwd || configuredCwd || process.cwd();
  const isFallbackWorkspace = !effectiveWorkspaceCwd && !configuredCwd;
  await ensureAbsoluteDirectory(cwd, { createIfMissing: true });

  if (isFallbackWorkspace) {
    await onLog(
      "stderr",
      `[paperclip:lmstudio] WARNING: Running in fallback workspace "${cwd}". ` +
        `File writes and destructive commands are blocked. ` +
        `Configure adapterConfig.cwd or link a project workspace to fix this.\n`,
    );
  }

  // --- Build environment ---
  const envConfig = parseObject(config.env);
  const env: Record<string, string> = { ...buildPaperclipEnv(agent) };
  env.PAPERCLIP_RUN_ID = runId;

  const wakeTaskId =
    (typeof context.taskId === "string" && context.taskId.trim().length > 0 && context.taskId.trim()) ||
    (typeof context.issueId === "string" && context.issueId.trim().length > 0 && context.issueId.trim()) ||
    null;
  const wakeReason =
    typeof context.wakeReason === "string" && context.wakeReason.trim().length > 0
      ? context.wakeReason.trim()
      : null;
  const wakeCommentId =
    (typeof context.wakeCommentId === "string" && context.wakeCommentId.trim().length > 0 && context.wakeCommentId.trim()) ||
    (typeof context.commentId === "string" && context.commentId.trim().length > 0 && context.commentId.trim()) ||
    null;
  const approvalId =
    typeof context.approvalId === "string" && context.approvalId.trim().length > 0
      ? context.approvalId.trim()
      : null;
  const approvalStatus =
    typeof context.approvalStatus === "string" && context.approvalStatus.trim().length > 0
      ? context.approvalStatus.trim()
      : null;

  if (wakeTaskId) env.PAPERCLIP_TASK_ID = wakeTaskId;
  if (wakeReason) env.PAPERCLIP_WAKE_REASON = wakeReason;
  if (wakeCommentId) env.PAPERCLIP_WAKE_COMMENT_ID = wakeCommentId;
  if (approvalId) env.PAPERCLIP_APPROVAL_ID = approvalId;
  if (approvalStatus) env.PAPERCLIP_APPROVAL_STATUS = approvalStatus;
  if (effectiveWorkspaceCwd) env.PAPERCLIP_WORKSPACE_CWD = effectiveWorkspaceCwd;
  if (workspaceId) env.PAPERCLIP_WORKSPACE_ID = workspaceId;
  if (workspaceRepoUrl) env.PAPERCLIP_WORKSPACE_REPO_URL = workspaceRepoUrl;
  if (workspaceRepoRef) env.PAPERCLIP_WORKSPACE_REPO_REF = workspaceRepoRef;

  const workspaceBranch = asString(workspaceContext.branchName, "") || null;
  if (workspaceBranch) env.PAPERCLIP_WORKSPACE_BRANCH = workspaceBranch;

  for (const [key, value] of Object.entries(envConfig)) {
    if (typeof value === "string") env[key] = value;
  }

  const hasExplicitApiKey =
    typeof envConfig.PAPERCLIP_API_KEY === "string" && (envConfig.PAPERCLIP_API_KEY as string).trim().length > 0;
  if (!hasExplicitApiKey && authToken) {
    env.PAPERCLIP_API_KEY = authToken;
  }

  // --- Report invocation meta ---
  if (onMeta) {
    await onMeta({
      adapterType: "lmstudio_direct",
      command: `${baseUrl}/v1/chat/completions`,
      cwd,
      commandNotes: instructionsFilePath
        ? [`Agent instructions: ${instructionsFilePath}`]
        : [],
      env: redactEnvForLogs(env),
      prompt: promptTemplate,
      context,
    });
  }

  // --- Build system prompt ---
  let systemPrompt: string;
  if (instructionsFilePath) {
    const communicationStyleFile = asString(config.communicationStyleFile, "").trim() || undefined;
    systemPrompt = await buildSystemPrompt({
      instructionsFilePath,
      agentId: agent.id,
      agentName: agent.name,
      companyId: agent.companyId,
      runId,
      cwd,
      env,
      context,
      communicationStyleFile,
    });
  } else {
    systemPrompt = `You are ${agent.name} (agent ${agent.id}). Work autonomously on tasks assigned to you.`;
  }

  // --- Build user prompt ---
  let userPrompt = renderTemplate(promptTemplate, {
    agentId: agent.id,
    companyId: agent.companyId,
    runId,
    company: { id: agent.companyId },
    agent,
    run: { id: runId, source: "on_demand" },
    context,
  });

  // Control thinking mode for Qwen models
  const modelLower = model.toLowerCase();
  if (modelLower.includes("qwen")) {
    if (suppressThinking) {
      userPrompt = "/no_think\n" + userPrompt;
    } else {
      userPrompt = "/think\n" + userPrompt;
    }
  }

  // --- Session resume ---
  const runtimeSessionParams = parseObject(runtime.sessionParams);
  const runtimeSessionId = asString(runtimeSessionParams.sessionId, runtime.sessionId ?? "");
  let sessionId = runtimeSessionId || null;

  let messages: ChatMessage[] = [];

  if (sessionId) {
    const previousMessages = await loadMessages(sessionId);
    if (previousMessages && previousMessages.length > 0) {
      await onLog("stderr", `[paperclip:lmstudio] Resuming session "${sessionId}" with ${previousMessages.length} messages\n`);
      messages = previousMessages;
      messages.push({ role: "user", content: userPrompt });
    } else {
      await onLog("stderr", `[paperclip:lmstudio] Session "${sessionId}" not found, starting fresh\n`);
      sessionId = null;
    }
  }

  if (messages.length === 0) {
    sessionId = generateSessionId();
    messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];
  }

  // --- Emit init event ---
  emitEvent(onLog, {
    type: "system",
    subtype: "init",
    model: model || "default",
    session_id: sessionId,
  });

  // --- Agentic loop ---
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let lastAssistantText = "";
  let resolvedModel = model || "unknown";
  let timedOut = false;
  let exitedCleanly = false;
  const startTime = Date.now();

  let consecutiveMalformed = 0;
  const loopDetector = new LoopDetector();

  try {
  for (let turn = 0; turn < maxTurns; turn++) {
    if (timeoutSec > 0) {
      const elapsedSec = (Date.now() - startTime) / 1000;
      if (elapsedSec >= timeoutSec) {
        timedOut = true;
        await onLog("stderr", `[paperclip:lmstudio] Timed out after ${timeoutSec}s\n`);
        break;
      }
    }

    // --- Pre-turn context budget check (CTXM-01..04) ---
    const budget = checkContextBudget(messages, maxContextTokens);
    if (budget.status === "warn") {
      emitEvent(onLog, {
        type: "system",
        subtype: "context_warning",
        estimated_tokens: budget.estimatedTokens,
        turn,
      });
      await onLog("stderr", `[paperclip:lmstudio] Context budget warning: ~${budget.estimatedTokens} tokens estimated (max: ${maxContextTokens})\n`);
    }
    if (budget.status === "abort") {
      await onLog("stderr", `[paperclip:lmstudio] Context budget exceeded: ~${budget.estimatedTokens} tokens. Aborting gracefully.\n`);

      const messagesFile = await saveMessages(sessionId!, messages);
      emitEvent(onLog, {
        type: "result",
        subtype: "context_budget_abort",
        is_error: false,
        estimated_tokens: budget.estimatedTokens,
        turns_completed: turn,
        result: lastAssistantText,
        session_id: sessionId,
      });

      return {
        exitCode: 0,
        signal: null,
        timedOut: false,
        errorMessage: null,
        errorCode: "context_budget_abort",
        usage: {
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          cachedInputTokens: 0,
        },
        sessionId,
        sessionParams: { sessionId, cwd, messagesFile },
        sessionDisplayId: sessionId,
        provider: "lmstudio",
        model: resolvedModel,
        billingType: "unknown",
        costUsd: 0,
        resultJson: {
          result: lastAssistantText,
          model: resolvedModel,
          session_id: sessionId,
          turns: turn,
        },
        summary: lastAssistantText || `Context budget abort at ~${budget.estimatedTokens} tokens after ${turn} turns`,
      };
    }

    // --- Call LM Studio API ---
    let response: LmStudioResponse;
    try {
      const fetchTimeout = timeoutSec > 0
        ? Math.max(5000, (timeoutSec - (Date.now() - startTime) / 1000) * 1000)
        : 300_000;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), fetchTimeout);

      const res = await fetchWithRetry(
        `${baseUrl}/v1/chat/completions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: model || undefined,
            messages,
            tools: toolDefinitions,
            tool_choice: "auto",
            temperature,
          }),
          signal: controller.signal,
        },
        onLog,
      );

      clearTimeout(timer);

      if (!res.ok) {
        const body = await res.text();
        return {
          exitCode: 1,
          signal: null,
          timedOut: false,
          errorMessage: `LM Studio API error: ${res.status} ${res.statusText} - ${body}`,
          errorCode: "lmstudio_api_error",
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            cachedInputTokens: 0,
          },
          sessionId,
          sessionParams: { sessionId, cwd },
          sessionDisplayId: sessionId,
          provider: "lmstudio",
          model: resolvedModel,
          billingType: "unknown",
          costUsd: 0,
          resultJson: {
            result: `LM Studio API error: ${res.status} ${res.statusText}`,
            lmstudio_status: res.status,
            lmstudio_body: body?.slice(0, 1000) ?? "(no body)",
            model: resolvedModel,
            session_id: sessionId,
            turns: turn,
          },
          summary: `LM Studio API error: ${res.status} ${res.statusText}`,
        };
      }

      response = (await res.json()) as LmStudioResponse;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isConnectionError = message.includes("ECONNREFUSED") || message.includes("fetch failed");
      const errCode = isConnectionError ? "lmstudio_connection_error" : "lmstudio_api_error";
      const errMsg = isConnectionError
        ? `Cannot connect to LM Studio at ${baseUrl}. Is LM Studio running?`
        : `LM Studio API call failed: ${message}`;
      return {
        exitCode: 1,
        signal: null,
        timedOut: message.includes("aborted"),
        errorMessage: errMsg,
        errorCode: errCode,
        usage: {
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          cachedInputTokens: 0,
        },
        sessionId,
        sessionParams: { sessionId, cwd },
        sessionDisplayId: sessionId,
        provider: "lmstudio",
        model: resolvedModel,
        billingType: "unknown",
        costUsd: 0,
        resultJson: {
          result: errMsg,
          error_code: errCode,
          model: resolvedModel,
          session_id: sessionId,
          turns: turn,
        },
        summary: errMsg,
      };
    }

    // --- Accumulate usage ---
    if (response.usage) {
      totalInputTokens += response.usage.prompt_tokens;
      totalOutputTokens += response.usage.completion_tokens;
    }
    if (response.model) {
      resolvedModel = response.model;
    }

    const choice = response.choices[0];
    if (!choice) {
      return {
        exitCode: 1,
        signal: null,
        timedOut: false,
        errorMessage: "LM Studio returned no choices",
        errorCode: "lmstudio_empty_response",
        provider: "lmstudio",
        model: resolvedModel,
        billingType: "unknown",
        costUsd: 0,
      };
    }

    const assistantMessage = choice.message;
    let toolCalls = assistantMessage.tool_calls;
    let contentText = assistantMessage.content ?? "";

    // --- Handle thinking blocks ---
    if (contentText) {
      const { cleaned, thinking } = extractThinking(contentText);
      if (thinking) {
        emitEvent(onLog, { type: "thinking", content: thinking });
        await onLog("stderr", `[paperclip:lmstudio] <think> (${thinking.length} chars)\n`);
      }
      contentText = cleaned;
    }

    // --- Fallback: parse tool calls from text ---
    if (!toolCalls?.length && contentText) {
      const parsed = parseToolCallsFromText(contentText);
      if (parsed) {
        toolCalls = parsed;
        await onLog("stderr", `[paperclip:lmstudio] Parsed ${parsed.length} tool call(s) from text\n`);
      }
    }

    // --- Emit assistant message ---
    if (contentText) {
      lastAssistantText = contentText;
      emitEvent(onLog, {
        type: "assistant",
        message: { role: "assistant", content: [{ type: "text", text: contentText }] },
      });
    }

    // --- No tool calls? We're done. ---
    if (!toolCalls?.length) {
      messages.push({ role: "assistant", content: contentText || null });
      exitedCleanly = true;
      break;
    }

    // --- Add assistant message with tool calls to history ---
    messages.push({
      role: "assistant",
      content: contentText || null,
      tool_calls: toolCalls,
    });

    // --- Execute tool calls ---
    for (const toolCall of toolCalls) {
      const toolName = toolCall.function.name;
      const { args: toolArgs, parseError } = safeParseArgs(toolCall.function.arguments);

      if (parseError) {
        consecutiveMalformed++;
        await onLog("stderr", `[paperclip:lmstudio] Malformed tool args for ${toolName} (${consecutiveMalformed} consecutive)\n`);

        const errorResult = "Failed to parse tool arguments as JSON. Please retry with valid JSON.";
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: errorResult,
        });

        // After 3 consecutive malformed calls, inject a system nudge
        if (consecutiveMalformed >= 3) {
          messages.push({
            role: "system",
            content: "IMPORTANT: Format all tool arguments as valid JSON objects. Use double quotes for strings, ensure brackets are balanced, and escape special characters.",
          });
          consecutiveMalformed = 0;
        }
        continue;
      }

      consecutiveMalformed = 0;

      // --- RELY-03: Fingerprint loop detection BEFORE execution ---
      const fpResult = loopDetector.checkFingerprint(toolName, toolArgs);
      if (fpResult === "warning") {
        // D-09: Block execution entirely -- don't call executeTool()
        const syntheticResult = `BLOCKED: You already called ${toolName} with these exact arguments. ` +
          `The result is identical to your previous call. Use the data you already have. ` +
          `If you need different data, change your arguments.`;
        // D-12: Log the block
        await onLog("stderr", `[paperclip:lmstudio] BLOCKED duplicate call: ${toolName} -- not executed\n`);
        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: syntheticResult,
        });
        continue; // Skip to next tool call
      }
      if (fpResult === "loop") {
        await onLog("stderr", `[paperclip:lmstudio] Loop detected: ${toolName} called with identical args ${FINGERPRINT_LOOP_THRESHOLD} consecutive times\n`);
        const messagesFile = await saveMessages(sessionId!, messages);
        emitEvent(onLog, {
          type: "result",
          subtype: "stuck_loop",
          is_error: true,
          result: `Loop detected: ${toolName} repeated ${FINGERPRINT_LOOP_THRESHOLD} times`,
          tool_name: toolName,
          turns_completed: turn,
          session_id: sessionId,
        });
        return {
          exitCode: 1,
          signal: null,
          timedOut: false,
          errorMessage: `Agent stuck in loop: ${toolName} called with identical args ${FINGERPRINT_LOOP_THRESHOLD} consecutive times`,
          errorCode: "stuck_loop",
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            cachedInputTokens: 0,
          },
          sessionId,
          sessionParams: { sessionId, cwd, messagesFile },
          sessionDisplayId: sessionId,
          provider: "lmstudio",
          model: resolvedModel,
          billingType: "unknown",
          costUsd: 0,
          resultJson: {
            result: `Loop detected: ${toolName}`,
            model: resolvedModel,
            session_id: sessionId,
            turns: turn,
          },
          summary: `Loop detected: ${toolName} called with identical args ${FINGERPRINT_LOOP_THRESHOLD} consecutive times`,
        };
      }

      // --- LOOP-05: Endpoint repetition detection BEFORE execution ---
      if (toolName === "http_request" || toolName === "run_command") {
        const epResult = loopDetector.checkEndpointRepetition(toolName, toolArgs);
        if (epResult === "warning") {
          const syntheticResult =
            `BLOCKED: You have called the same API endpoint 3 consecutive times. ` +
            `If the request failed, read the error above and fix the URL or body. ` +
            `If it succeeded, you already have the data -- do not re-fetch. ` +
            `Change your approach before retrying.`;
          await onLog("stderr", `[paperclip:lmstudio] BLOCKED endpoint repetition: same endpoint hit 3 times -- not executed\n`);
          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: syntheticResult,
          });
          continue; // Skip to next tool call -- do NOT execute
        }
        if (epResult === "loop") {
          await onLog("stderr", `[paperclip:lmstudio] Endpoint repetition loop: same endpoint hit 4 times -- terminating\n`);
          const messagesFile = await saveMessages(sessionId!, messages);
          emitEvent(onLog, {
            type: "result",
            subtype: "stuck_loop",
            is_error: true,
            result: "Endpoint repetition loop",
            tool_name: toolName,
            turns_completed: turn,
            session_id: sessionId,
          });
          return {
            exitCode: 1,
            signal: null,
            timedOut: false,
            errorMessage: `Agent stuck in endpoint loop: same API endpoint called ${ENDPOINT_REP_LOOP_THRESHOLD} consecutive times with varying args`,
            errorCode: "stuck_loop",
            usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens, cachedInputTokens: 0 },
            sessionId,
            sessionParams: { sessionId, cwd, messagesFile },
            sessionDisplayId: sessionId,
            provider: "lmstudio",
            model: resolvedModel,
            billingType: "unknown",
            costUsd: 0,
            resultJson: { result: "Endpoint repetition loop", model: resolvedModel, session_id: sessionId, turns: turn },
            summary: "Agent stuck in endpoint loop",
          };
        }
      }

      emitEvent(onLog, {
        type: "assistant",
        message: {
          role: "assistant",
          content: [{ type: "tool_use", name: toolName, input: toolArgs }],
        },
      });

      await onLog("stderr", `[paperclip:lmstudio] tool: ${toolName}\n`);

      const result = await executeTool(toolName, toolArgs, cwd, env, { readOnly: isFallbackWorkspace });

      const logResult = result.length > 500 ? result.slice(0, 500) + "..." : result;
      await onLog("stderr", `[paperclip:lmstudio] result: ${logResult}\n`);

      // RELY-02: Truncate result before pushing to messages
      const truncatedResult = truncateToolResult(result);
      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: truncatedResult,
      });

      // --- HTTP 4xx error nudge (LOOP-04) ---
      if (toolName === "http_request" && result.startsWith("HTTP 4")) {
        const statusMatch = result.match(/^HTTP (\d+)/);
        const statusCode = statusMatch?.[1] ?? "4xx";
        messages.push({
          role: "system",
          content:
            `The http_request returned HTTP ${statusCode}. READ the response body above carefully -- it tells you what is wrong. ` +
            `Fix the request (URL, method, headers, or body) based on the error message before retrying. ` +
            `Do NOT retry the same request unchanged.`,
        });
      }

      if (toolName === "run_command" && /HTTP\/[\d.]+ 4\d\d/.test(result)) {
        messages.push({
          role: "system",
          content:
            `The command returned an HTTP 4xx error. READ the response body in the output above -- it explains what is wrong. ` +
            `Fix the request before retrying. Do NOT run the same curl command unchanged.`,
        });
      }

    }

    // --- Loop detection: no-progress check (LOOP-02, LOOP-03) ---
    // Any tool usage counts as progress. The no-progress detector catches turns
    // where the agent produces only text without using any tool. Previously this
    // only counted Paperclip API calls, which killed agents doing legitimate
    // file I/O, builds, and code editing.
    {
      const hadToolCall = (toolCalls?.length ?? 0) > 0;
      const progressResult = loopDetector.checkProgress(hadToolCall);
      if (progressResult === "no_progress") {
        await onLog("stderr", `[paperclip:lmstudio] No progress: ${NO_PROGRESS_THRESHOLD} consecutive turns without any tool usage\n`);
        const messagesFile = await saveMessages(sessionId!, messages);
        emitEvent(onLog, {
          type: "result",
          subtype: "no_progress",
          is_error: true,
          result: `No progress: ${NO_PROGRESS_THRESHOLD} turns without any tool usage`,
          turns_completed: turn,
          session_id: sessionId,
        });
        return {
          exitCode: 0,
          signal: null,
          timedOut: false,
          errorMessage: null,
          errorCode: "no_progress",
          usage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            cachedInputTokens: 0,
          },
          sessionId,
          sessionParams: { sessionId, cwd, messagesFile },
          sessionDisplayId: sessionId,
          provider: "lmstudio",
          model: resolvedModel,
          billingType: "unknown",
          costUsd: 0,
          resultJson: {
            result: "No progress detected",
            model: resolvedModel,
            session_id: sessionId,
            turns: turn,
          },
          summary: `No progress: ${NO_PROGRESS_THRESHOLD} consecutive turns without any tool usage`,
        };
      }
    }
  }
  } catch (loopError) {
    const errMsg = loopError instanceof Error ? loopError.message : String(loopError);
    await onLog("stderr", `[paperclip:lmstudio] Agentic loop crashed: ${errMsg}\n`);

    emitEvent(onLog, {
      type: "result",
      subtype: "error_crash",
      is_error: true,
      result: `Agent crashed: ${errMsg}`,
      usage: {
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
        cache_read_input_tokens: 0,
      },
      total_cost_usd: 0,
      model: resolvedModel,
      session_id: sessionId,
    });

    return {
      exitCode: 1,
      signal: null,
      timedOut: false,
      errorMessage: errMsg,
      errorCode: "crash",
      usage: {
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        cachedInputTokens: 0,
      },
      sessionId,
      sessionParams: { sessionId, cwd },
      sessionDisplayId: sessionId,
      provider: "lmstudio",
      model: resolvedModel,
      billingType: "unknown",
      costUsd: 0,
      resultJson: { result: `Agent crashed: ${errMsg}`, model: resolvedModel, session_id: sessionId, turns: 0 },
      summary: `Agent crashed: ${errMsg}`,
    };
  }

  // --- Save session ---
  const messagesFile = await saveMessages(sessionId!, messages);
  const sessionParams: Record<string, unknown> = {
    sessionId,
    cwd,
    messagesFile,
    ...(workspaceId ? { workspaceId } : {}),
    ...(workspaceRepoUrl ? { repoUrl: workspaceRepoUrl } : {}),
    ...(workspaceRepoRef ? { repoRef: workspaceRepoRef } : {}),
  };

  // --- Emit result event ---
  emitEvent(onLog, {
    type: "result",
    subtype: timedOut ? "error_timeout" : "success",
    is_error: timedOut,
    result: lastAssistantText,
    usage: {
      input_tokens: totalInputTokens,
      output_tokens: totalOutputTokens,
      cache_read_input_tokens: 0,
    },
    total_cost_usd: 0,
    model: resolvedModel,
    session_id: sessionId,
  });

  // Emit heartbeat_summary for morning review (CEOX-02, D-05)
  // Only on clean exit (agent decided to stop) -- not on timeout or maxTurns exhaustion
  if (!timedOut) {
    emitEvent(onLog, {
      type: "heartbeat_summary",
      exit_reason: exitedCleanly ? "clean" : "max_turns",
      steps_completed: messages.filter((m) => m.role === "assistant").length,
      total_turns: messages.filter((m) => m.role === "assistant").length,
      final_text: lastAssistantText.slice(0, 500),
    });
  }

  return {
    exitCode: timedOut ? 1 : 0,
    signal: null,
    timedOut,
    errorMessage: timedOut ? `Timed out after ${timeoutSec}s` : null,
    errorCode: timedOut ? "timeout" : null,
    usage: {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      cachedInputTokens: 0,
    },
    sessionId,
    sessionParams,
    sessionDisplayId: sessionId,
    provider: "lmstudio",
    model: resolvedModel,
    billingType: "unknown",
    costUsd: 0,
    resultJson: {
      result: lastAssistantText,
      model: resolvedModel,
      session_id: sessionId,
      turns: messages.filter((m) => m.role === "assistant").length,
    },
    summary: lastAssistantText,
  };
}

// ---------------------------------------------------------------------------
// Environment test
// ---------------------------------------------------------------------------

function summarizeStatus(checks: AdapterEnvironmentCheck[]): AdapterEnvironmentTestResult["status"] {
  if (checks.some((c) => c.level === "error")) return "fail";
  if (checks.some((c) => c.level === "warn")) return "warn";
  return "pass";
}

export async function testEnvironment(
  ctx: AdapterEnvironmentTestContext,
): Promise<AdapterEnvironmentTestResult> {
  const checks: AdapterEnvironmentCheck[] = [];
  const config = parseObject(ctx.config);
  const baseUrl = asString(config.baseUrl, "http://localhost:1234");
  const cwd = asString(config.cwd, process.cwd());

  try {
    await ensureAbsoluteDirectory(cwd, { createIfMissing: true });
    checks.push({
      code: "lmstudio_cwd_valid",
      level: "info",
      message: `Working directory is valid: ${cwd}`,
    });
  } catch (err) {
    checks.push({
      code: "lmstudio_cwd_invalid",
      level: "error",
      message: err instanceof Error ? err.message : "Invalid working directory",
      detail: cwd,
    });
  }

  try {
    const res = await fetch(`${baseUrl}/v1/models`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = await res.json() as { data?: Array<{ id: string }> };
      const modelCount = body.data?.length ?? 0;
      checks.push({
        code: "lmstudio_connected",
        level: "info",
        message: `LM Studio is reachable at ${baseUrl} (${modelCount} model(s) loaded)`,
      });
    } else {
      checks.push({
        code: "lmstudio_api_error",
        level: "error",
        message: `LM Studio returned ${res.status} ${res.statusText}`,
        hint: `Verify LM Studio is running and accepting connections at ${baseUrl}`,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    checks.push({
      code: "lmstudio_unreachable",
      level: "error",
      message: `Cannot connect to LM Studio at ${baseUrl}`,
      detail: message,
      hint: "Start LM Studio and ensure the local server is enabled (Settings > Local Server).",
    });
  }

  const model = asString(config.model, "");
  if (model) {
    checks.push({
      code: "lmstudio_model_configured",
      level: "info",
      message: `Model configured: ${model}`,
    });
  } else {
    checks.push({
      code: "lmstudio_model_default",
      level: "info",
      message: "No model specified; LM Studio will use the currently loaded model.",
    });
  }

  const instructionsFilePath = asString(config.instructionsFilePath, "").trim();
  if (instructionsFilePath) {
    try {
      const { readFile } = await import("node:fs/promises");
      const content = await readFile(instructionsFilePath, "utf-8");
      checks.push({
        code: "lmstudio_instructions_readable",
        level: "info",
        message: `Instructions file readable: ${instructionsFilePath} (${content.length} chars)`,
      });
    } catch {
      checks.push({
        code: "lmstudio_instructions_unreadable",
        level: "warn",
        message: `Cannot read instructions file: ${instructionsFilePath}`,
        hint: "Verify the file exists and is readable.",
      });
    }
  }

  return {
    adapterType: ctx.adapterType,
    status: summarizeStatus(checks),
    checks,
    testedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Model discovery
// ---------------------------------------------------------------------------

export async function listLmStudioModels(
  baseUrl = "http://localhost:1234",
): Promise<{ id: string; label: string }[]> {
  try {
    const res = await fetch(`${baseUrl}/v1/models`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { data?: Array<{ id: string; owned_by?: string }> };
    return (body.data ?? []).map((m) => ({
      id: m.id,
      label: m.id,
    }));
  } catch {
    return [];
  }
}
