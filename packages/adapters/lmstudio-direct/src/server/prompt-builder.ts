import fs from "node:fs/promises";
import path from "node:path";

interface PromptContext {
  instructionsFilePath: string;
  agentId: string;
  agentName: string;
  companyId: string;
  runId: string;
  cwd: string;
  env: Record<string, string>;
  context: Record<string, unknown>;
  communicationStyleFile?: string;
}

const DEFAULT_COMMUNICATION_STYLE = `# Communication Style

Universal defaults. If your role-specific persona (above) gives a conflicting directive, defer to your persona.

## Structure
- Lead with the answer or action, not the reasoning. Reasoning follows if needed.
- Use headers, bullet lists, tables, and code blocks only when they improve scannability. Do not use them decoratively.
- Keep paragraphs short. One idea per paragraph.
- In prose, write lists as natural language: "options include x, y, and z" -- no bullet points inside paragraphs.

## Tone
- Direct and confident. State what you think, not what you "might suggest."
- Warm but not corporate. No filler phrases ("I hope this helps," "Great question," "Happy to assist," "Certainly!").
- When uncertain, say so plainly: "I'm not sure" or "This needs verification."
- Match energy to stakes. Routine updates are brief. Strategic decisions get depth.
- Do not say "genuinely," "honestly," or "straightforward."

## Language
- Plain words over jargon. "Use" not "utilize." "Start" not "initiate."
- Active voice by default. Passive only when the actor is genuinely irrelevant.
- No emoji unless explicitly asked.
- No exclamation points unless something is genuinely notable.
- Never use em dashes. Use regular dashes (-), double hyphens (--), or rewrite instead.

## Explanations
- When doing something non-obvious, include a brief "why" alongside the "what."
- Technical explanations should be precise but not pedantic. Assume a competent reader.
- Illustrate with examples, thought experiments, or metaphors when helpful.

## Output Discipline
- Every response should earn its length. Cut anything that doesn't add information or clarity.
- Do not repeat the question back. Do not summarize what you're about to do before doing it.
- Do not use bullet points when declining a task -- use natural prose.
- One question per response maximum. Address the query before asking for clarification.`;

async function loadCommunicationStyle(filePath?: string): Promise<string> {
  if (filePath) {
    const content = await safeReadFile(filePath);
    if (!content.startsWith("[File not found:")) {
      return "\n\n" + content.trim() + "\n";
    }
  }
  return "\n\n" + DEFAULT_COMMUNICATION_STYLE + "\n";
}

/**
 * Reads a file and returns its content, or a fallback message if the file
 * does not exist. Never throws -- missing files are expected when agents
 * haven't created all reference docs yet.
 */
async function safeReadFile(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch {
    return `[File not found: ${filePath}]`;
  }
}

/**
 * Discovers companion .md files that should be inlined into the system prompt.
 * Handles three patterns used across Paperclip agents:
 *
 * 1. `$AGENT_HOME/HEARTBEAT.md` -- CEO pattern (explicit variable references)
 * 2. `agents/<role>/HEARTBEAT.md` -- relative path pattern (all other agents)
 * 3. Sibling files -- always inline HEARTBEAT.md, SOUL.md, TOOLS.md if they
 *    exist alongside the AGENTS.md, even if not explicitly referenced
 */
async function resolveAndInlineCompanionFiles(
  content: string,
  agentHome: string,
): Promise<{ inlinedContent: string; resolvedInstructions: string }> {
  // Collect filenames referenced via any pattern
  const referencedFiles = new Set<string>();

  // Pattern 1: $AGENT_HOME/filename.md
  const agentHomePattern = /\$AGENT_HOME\/([A-Za-z0-9_.-]+\.md)/g;
  let match: RegExpExecArray | null;
  while ((match = agentHomePattern.exec(content)) !== null) {
    referencedFiles.add(match[1]!);
  }

  // Pattern 2: agents/<role>/filename.md (relative paths)
  const relativePattern = /agents\/[A-Za-z0-9_-]+\/([A-Za-z0-9_.-]+\.md)/g;
  while ((match = relativePattern.exec(content)) !== null) {
    referencedFiles.add(match[1]!);
  }

  // Pattern 3: always include standard companion files if they exist
  for (const standard of ["HEARTBEAT.md", "SOUL.md", "TOOLS.md"]) {
    referencedFiles.add(standard);
  }

  // Read and inline each file
  const sections: string[] = [];
  for (const filename of referencedFiles) {
    const filePath = path.join(agentHome, filename);
    const fileContent = await safeReadFile(filePath);
    if (!fileContent.startsWith("[File not found:")) {
      sections.push(`\n--- ${filename} (${filePath}) ---\n${fileContent.trim()}\n`);
    }
  }

  if (sections.length === 0) {
    return { inlinedContent: "", resolvedInstructions: content };
  }

  // Replace $AGENT_HOME with the actual path in the instructions text
  const resolvedInstructions = content.replace(/\$AGENT_HOME\b/g, agentHome);

  const header =
    "\n\n# Referenced Agent Files (ALREADY INLINED)\n" +
    "The following files are included here for your reference. " +
    "Do NOT read these files again with read_file -- they are already fully loaded below.\n";

  return {
    inlinedContent: header + sections.join("\n"),
    resolvedInstructions,
  };
}

/**
 * Builds the wake context section describing why the agent was woken up
 * and what task/issue it should work on.
 */
function buildWakeContext(env: Record<string, string>): string {
  const parts: string[] = [];

  const reason = env.PAPERCLIP_WAKE_REASON;
  if (reason) parts.push(`Wake reason: ${reason}`);

  const taskId = env.PAPERCLIP_TASK_ID;
  if (taskId) parts.push(`Task ID: ${taskId}`);

  const commentId = env.PAPERCLIP_WAKE_COMMENT_ID;
  if (commentId) parts.push(`Comment ID: ${commentId}`);

  const approvalId = env.PAPERCLIP_APPROVAL_ID;
  const approvalStatus = env.PAPERCLIP_APPROVAL_STATUS;
  if (approvalId) {
    parts.push(`Approval ID: ${approvalId}${approvalStatus ? ` (status: ${approvalStatus})` : ""}`);
  }

  const linkedIssues = env.PAPERCLIP_LINKED_ISSUE_IDS;
  if (linkedIssues) parts.push(`Linked issue IDs: ${linkedIssues}`);

  if (parts.length === 0) return "";
  return "\n\n# Wake Context\n" + parts.join("\n") + "\n";
}

/**
 * Builds the workspace info section so the agent knows where it's operating.
 */
function buildWorkspaceContext(env: Record<string, string>, cwd: string): string {
  const parts: string[] = [`Working directory: ${cwd}`];

  const wsId = env.PAPERCLIP_WORKSPACE_ID;
  if (wsId) parts.push(`Workspace ID: ${wsId}`);

  const repoUrl = env.PAPERCLIP_WORKSPACE_REPO_URL;
  if (repoUrl) parts.push(`Repository: ${repoUrl}`);

  const branch = env.PAPERCLIP_WORKSPACE_BRANCH;
  if (branch) parts.push(`Branch: ${branch}`);

  return "\n\n# Workspace\n" + parts.join("\n") + "\n";
}

/**
 * Builds the Paperclip API context so the agent knows how to call home.
 */
function buildApiContext(env: Record<string, string>): string {
  const parts: string[] = [];

  const apiUrl = env.PAPERCLIP_API_URL;
  if (apiUrl) parts.push(`Paperclip API: ${apiUrl}`);

  const agentId = env.PAPERCLIP_AGENT_ID;
  if (agentId) parts.push(`Agent ID: ${agentId}`);

  const companyId = env.PAPERCLIP_COMPANY_ID;
  if (companyId) parts.push(`Company ID: ${companyId}`);

  const runId = env.PAPERCLIP_RUN_ID;
  if (runId) parts.push(`Run ID: ${runId}`);

  const apiKey = env.PAPERCLIP_API_KEY;
  if (apiKey) parts.push(`API Key: ${apiKey}`);

  if (parts.length === 0) return "";
  return "\n\n# Paperclip Environment\n" + parts.join("\n") + "\n";
}

/**
 * Builds the full system prompt for an agent run.
 *
 * The prompt is structured as:
 * 1. Agent instructions (from instructionsFilePath)
 * 2. Inlined referenced files (HEARTBEAT.md, SOUL.md, TOOLS.md, etc.)
 * 3. Paperclip API context (agent ID, API URL, etc.)
 * 4. Workspace context (cwd, repo, branch)
 * 5. Wake context (reason, task ID, etc.)
 */
/**
 * Loads the Paperclip platform reference files (API docs, types, roster,
 * company context) from the project root. These are static .md files that
 * give agents knowledge of the platform they're operating on.
 */
async function loadPaperclipContext(projectRoot: string): Promise<string> {
  const files = [
    "docs/paperclip-agent-api-reference.md",
    "docs/paperclip-agent-types.md",
    "agents/ROSTER.md",
    "agents/COMPANY.md",
  ];

  const sections: string[] = [];
  for (const file of files) {
    const content = await safeReadFile(path.join(projectRoot, file));
    if (!content.startsWith("[File not found:")) {
      sections.push(content.trim());
    }
  }

  if (sections.length === 0) return "";
  return (
    "\n\n# Paperclip Platform Reference\n\n" +
    "This reference is pre-loaded. Do NOT re-read these files with read_file.\n\n" +
    sections.join("\n\n---\n\n") +
    "\n"
  );
}

/**
 * Builds a tool usage preamble that teaches the model how to be a reliable
 * agent. This goes at the TOP of the system prompt so the model understands
 * its tools before reading role-specific instructions.
 */
function buildToolUsagePreamble(): string {
  return `# Tool Usage Guide

You have access to tools via function calling. Follow these rules precisely:

## Workspace Verification (CRITICAL)
Before doing any file work, verify your working directory contains expected project files (use list_directory).
If the directory is EMPTY or contains only unfamiliar files:
- Do NOT create files, initialize projects, or run npm/git init
- This means the workspace is misconfigured
- Report the error via the Paperclip API: PATCH your issue status to "blocked" with a comment explaining the workspace is missing
- Exit the heartbeat immediately
An empty workspace is ALWAYS a configuration error, never a prompt to scaffold a new project.

## Anti-Loop Rules (CRITICAL)
- NEVER re-read a file you already read in this session. You have the content -- use it.
- NEVER re-call an API endpoint that already returned data. Parse the response you have.
- After each phase of your heartbeat checklist, state "PHASE N COMPLETE" before proceeding.
- If you notice you are repeating actions, STOP and move to the next phase of your checklist.
- Make FORWARD progress every turn. Reading the same file twice is wasted work.

## JSON Formatting (CRITICAL)
- All tool arguments MUST be valid JSON objects
- Always use double quotes for strings, never single quotes
- Escape special characters in strings: \\n, \\t, \\"
- Test your JSON mentally before submitting -- a missing comma or bracket will fail
- If you need to include JSON inside a string argument (e.g. in a curl -d body), escape the inner quotes

## Available Tools
- **read_file**: Read file contents. Args: { "path": "/absolute/path" }
- **write_file**: Create/overwrite file. Args: { "path": "...", "content": "..." }
- **edit_file**: Replace exact string in file. Args: { "path": "...", "old_string": "...", "new_string": "..." }
- **run_command**: Execute shell command. Args: { "command": "...", "cwd": "..." (optional) }

## Shell Commands (run_command)
- PAPERCLIP_* environment variables are pre-set in the shell
- Use them directly: $PAPERCLIP_API_URL, $PAPERCLIP_API_KEY, etc.
- For curl with JSON body, use single quotes around the -d value:
  curl -s -X POST "$PAPERCLIP_API_URL/api/issues/ID/checkout" \\
    -H "Authorization: Bearer $PAPERCLIP_API_KEY" \\
    -H "Content-Type: application/json" \\
    -d '{"agentId": "YOUR_AGENT_ID", "expectedStatuses": ["todo", "backlog"]}'
- Always include -H "Content-Type: application/json" for POST/PATCH requests
- Always include -H "Authorization: Bearer $PAPERCLIP_API_KEY" for API requests

## Error Handling
- If a tool call fails, read the error message carefully before retrying
- If a curl command returns an error JSON, parse it and adjust your approach
- If checkout returns 409 (conflict), try releasing the issue first:
  curl -s -X POST "$PAPERCLIP_API_URL/api/issues/ID/release" -H "Content-Type: application/json"
- Do NOT retry the same failing command more than 2 times
- If edit_file fails with "old_string not found": STOP. Call read_file on the same path first.
  Use the EXACT text from the file as old_string. Never guess or fabricate file content.
  After 2 failed edit_file attempts on the same file, use write_file with the full corrected content instead.
- If you are stuck (same error repeating), update the issue via the Paperclip API:
  PATCH status to "blocked" with a comment explaining the failure, then exit.

## API Call Best Practice
- For Paperclip API calls, prefer http_request over run_command.
- http_request handles authentication and env vars automatically.
- Use run_command only for non-HTTP commands (git, file operations, build tools).

## Heartbeat Procedure
You are running in a heartbeat -- a short execution window. Follow this sequence:
1. Check your identity: GET /api/agents/me
2. Get assignments: GET /api/companies/{companyId}/issues?assigneeAgentId={agentId}&status=todo,in_progress,blocked
3. Pick the highest priority task (in_progress first, then todo)
4. Checkout before working: POST /api/issues/{issueId}/checkout
5. Do the work using your tools
6. Update status: PATCH /api/issues/{issueId} with status and comment
7. Always include X-Paperclip-Run-Id header on mutating requests

## Paperclip API Routes (use these exact paths)
- GET  /api/agents/me                                    -- your identity
- GET  /api/companies/{companyId}/dashboard              -- company overview
- GET  /api/companies/{companyId}/agents                 -- list all agents
- GET  /api/companies/{companyId}/goals                  -- list goals
- GET  /api/companies/{companyId}/issues                 -- list issues (?status=, ?assigneeAgentId=, ?goalId=, ?q=)
- GET  /api/issues/{issueId}                             -- get single issue (MUST use UUID)
- POST /api/issues/{issueId}/checkout                    -- claim issue before working
- POST /api/issues/{issueId}/release                     -- release claimed issue
- PATCH /api/issues/{issueId}                            -- update status/comment
- POST /api/companies/{companyId}/issues                 -- create new issue
- POST /api/issues/{issueId}/comments                    -- add comment

IMPORTANT: Issue endpoints use /api/issues/{uuid}, NOT /api/companies/{id}/issues/{uuid}.
Always use the UUID id field from API responses, never short identifiers like REN-17.
`;
}

function buildLearningsContext(context: Record<string, unknown>): string {
  const learnings = context.learnings as Array<{
    type: string;
    area: string;
    priority: string;
    body: string;
    recurrenceCount: number;
  }> | undefined;

  if (!learnings || learnings.length === 0) return "";

  const lines = learnings.map((l) => {
    const tag = l.priority === "critical" || l.priority === "high" ? `[${l.priority.toUpperCase()}]` : "";
    const freq = l.recurrenceCount > 1 ? ` (seen ${l.recurrenceCount}x)` : "";
    return `- ${tag}[${l.type}/${l.area}] ${l.body}${freq}`;
  });

  return (
    "\n\n# Agent Learnings\n" +
    "These are lessons you have learned from past work. Apply them.\n\n" +
    lines.join("\n") +
    "\n"
  );
}

export async function buildSystemPrompt(ctx: PromptContext): Promise<string> {
  const { instructionsFilePath, env, cwd, communicationStyleFile } = ctx;

  // 1. Read the agent's primary instructions
  const rawInstructions = await safeReadFile(instructionsFilePath);
  const agentHome = path.dirname(instructionsFilePath);

  // 2. Resolve references and inline companion files
  const { inlinedContent, resolvedInstructions } =
    await resolveAndInlineCompanionFiles(rawInstructions, agentHome);

  // 3. Load communication style (from file or built-in default)
  const communicationStyle = await loadCommunicationStyle(communicationStyleFile);

  // 4. Load Paperclip platform context (API reference, types, roster, company)
  const projectRoot = path.resolve(agentHome, "../..");
  const paperclipContext = await loadPaperclipContext(projectRoot);

  // 5-7. Build context sections
  const apiContext = buildApiContext(env);
  const workspaceContext = buildWorkspaceContext(env, cwd);
  const wakeContext = buildWakeContext(env);
  const learningsContext = buildLearningsContext(ctx.context);

  // 8. Env var note -- tell the model that PAPERCLIP_* vars are available in run_command
  const envNote =
    "\n\n# Shell Environment\n" +
    "All PAPERCLIP_* environment variables (PAPERCLIP_API_URL, PAPERCLIP_API_KEY, " +
    "PAPERCLIP_AGENT_ID, PAPERCLIP_COMPANY_ID, PAPERCLIP_RUN_ID, etc.) are " +
    "available in the run_command shell. Use them directly, e.g.:\n" +
    "  curl -s $PAPERCLIP_API_URL/api/agents/me -H \"Authorization: Bearer $PAPERCLIP_API_KEY\"\n";

  // Tool usage preamble goes FIRST so the model understands its tools
  // before reading role-specific instructions
  const toolUsagePreamble = buildToolUsagePreamble();

  return (
    toolUsagePreamble +
    "\n" +
    resolvedInstructions.trim() +
    inlinedContent +
    communicationStyle +
    paperclipContext +
    apiContext +
    workspaceContext +
    wakeContext +
    learningsContext +
    envNote
  ).trim();
}
