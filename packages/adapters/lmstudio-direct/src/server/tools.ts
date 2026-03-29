import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

// ---------------------------------------------------------------------------
// OpenAI function-calling tool definitions
// ---------------------------------------------------------------------------

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export const toolDefinitions: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the contents of a file. Returns the full text content.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Absolute or relative file path" },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Create or overwrite a file with the given content.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Absolute or relative file path" },
          content: { type: "string", description: "Full file content to write" },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "edit_file",
      description:
        "Edit a file by replacing an exact string match. The old_string must appear exactly once in the file.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Absolute or relative file path" },
          old_string: { type: "string", description: "The exact string to find and replace" },
          new_string: { type: "string", description: "The replacement string" },
        },
        required: ["path", "old_string", "new_string"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_command",
      description:
        "Execute a shell command and return its stdout, stderr, and exit code. Use for git, curl, npm, and other CLI tools.",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "The shell command to execute" },
          cwd: {
            type: "string",
            description: "Working directory for the command (optional, defaults to agent cwd)",
          },
          timeout_ms: {
            type: "number",
            description: "Timeout in milliseconds (optional, defaults to 30000)",
          },
        },
        required: ["command"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "glob_files",
      description: "Find files matching a glob pattern. Returns a list of matching file paths.",
      parameters: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "Glob pattern (e.g. '**/*.ts', 'src/**/*.md')" },
          cwd: {
            type: "string",
            description: "Base directory for the search (optional, defaults to agent cwd)",
          },
        },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "grep_files",
      description:
        "Search file contents for a regex pattern. Returns matching lines with file paths and line numbers.",
      parameters: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "Regex pattern to search for" },
          path: {
            type: "string",
            description: "File or directory to search in (optional, defaults to agent cwd)",
          },
          glob: {
            type: "string",
            description: "Glob filter for files to search (e.g. '*.ts')",
          },
          max_results: {
            type: "number",
            description: "Maximum number of matching lines to return (optional, defaults to 50)",
          },
        },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_directory",
      description: "List the contents of a directory. Returns file and directory names with types.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Directory path (optional, defaults to agent cwd)",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "http_request",
      description:
        "Make an HTTP request. Supports $ENV_VAR expansion in URLs and headers. For Paperclip API calls, prefer http_request over run_command (handles auth and env vars automatically).",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The URL to request" },
          method: {
            type: "string",
            description: "HTTP method (GET, POST, PUT, PATCH, DELETE). Defaults to GET.",
          },
          headers: {
            type: "object",
            description: "Request headers as key-value pairs",
            additionalProperties: { type: "string" },
          },
          body: { type: "string", description: "Request body (for POST/PUT/PATCH)" },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "Search the web and return results with titles, URLs, and snippets. Uses DuckDuckGo. Short queries (1-6 words) work best.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query (1-6 words work best)" },
          max_results: {
            type: "number",
            description: "Maximum number of results to return (optional, defaults to 5, max 10)",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_fetch",
      description:
        "Fetch a URL and return its content as readable text. HTML is stripped to plain text. Useful for reading articles, documentation, and web pages.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The URL to fetch" },
          max_length: {
            type: "number",
            description: "Maximum character length of returned content (optional, defaults to 20000)",
          },
        },
        required: ["url"],
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Tool execution
// ---------------------------------------------------------------------------

interface ToolArgs {
  [key: string]: unknown;
}

function resolvePath(filePath: string, cwd: string): string {
  return path.isAbsolute(filePath) ? filePath : path.resolve(cwd, filePath);
}

const MAX_OUTPUT_CHARS = 100_000;

function truncate(text: string): string {
  if (text.length <= MAX_OUTPUT_CHARS) return text;
  return text.slice(0, MAX_OUTPUT_CHARS) + `\n...[truncated, ${text.length} total chars]`;
}

async function execReadFile(args: ToolArgs, cwd: string): Promise<string> {
  const filePath = resolvePath(String(args.path ?? ""), cwd);
  const content = await fs.readFile(filePath, "utf-8");
  return truncate(content);
}

async function execWriteFile(args: ToolArgs, cwd: string): Promise<string> {
  const filePath = resolvePath(String(args.path ?? ""), cwd);
  const content = String(args.content ?? "");
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf-8");
  return `Wrote ${content.length} bytes to ${filePath}`;
}

async function execEditFile(args: ToolArgs, cwd: string): Promise<string> {
  const filePath = resolvePath(String(args.path ?? ""), cwd);
  const oldStr = String(args.old_string ?? "");
  const newStr = String(args.new_string ?? "");
  const content = await fs.readFile(filePath, "utf-8");
  const count = content.split(oldStr).length - 1;
  if (count === 0) {
    return `Error: old_string not found in ${filePath}. RECOVERY: Call read_file on this path first to see the actual content, then use the exact text from the file as old_string. Do NOT retry with a guessed old_string.`;
  }
  if (count > 1) {
    return `Error: old_string found ${count} times in ${filePath} (must be unique)`;
  }
  const updated = content.replace(oldStr, newStr);
  await fs.writeFile(filePath, updated, "utf-8");
  return `Edited ${filePath} (replaced 1 occurrence)`;
}

function execRunCommand(args: ToolArgs, defaultCwd: string, extraEnv?: Record<string, string>): Promise<string> {
  let command = String(args.command ?? "");
  command = expandPaperclipEnvVars(command, extraEnv);
  const cmdCwd = args.cwd ? resolvePath(String(args.cwd), defaultCwd) : defaultCwd;
  const timeoutMs = typeof args.timeout_ms === "number" ? args.timeout_ms : 30_000;

  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;

    const child = spawn("sh", ["-c", command], {
      cwd: cmdCwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
        ...(extraEnv ?? {}),
      },
    });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        resolve(truncate(`[Timed out after ${timeoutMs}ms]\nstdout:\n${stdout}\nstderr:\n${stderr}`));
      }
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(`Error: ${err.message}`);
      }
    });

    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        const output = [
          stdout ? `stdout:\n${stdout}` : "",
          stderr ? `stderr:\n${stderr}` : "",
          `exit code: ${code ?? -1}`,
        ]
          .filter(Boolean)
          .join("\n");
        resolve(truncate(output));
      }
    });
  });
}

async function execGlobFiles(args: ToolArgs, defaultCwd: string): Promise<string> {
  const pattern = String(args.pattern ?? "");
  const globCwd = args.cwd ? resolvePath(String(args.cwd), defaultCwd) : defaultCwd;

  // Use find + shell globbing via sh -c as a portable approach
  // For simple patterns, we convert glob to find arguments
  const result = await execRunCommand(
    {
      command: `find . -path './${pattern}' -type f 2>/dev/null | head -200 | sort`,
      cwd: globCwd,
      timeout_ms: 10_000,
    },
    globCwd,
  );

  // If find doesn't work well with the pattern, fall back to ls -R
  if (result.includes("exit code: 0")) {
    const stdoutMatch = result.match(/stdout:\n([\s\S]*?)\n(?:stderr:|exit code:)/);
    const files = stdoutMatch?.[1]?.trim() ?? "";
    return files || "(no matching files)";
  }

  // Fallback: use a simpler approach with sh globbing
  const fallback = await execRunCommand(
    { command: `ls -1 ${pattern} 2>/dev/null | head -200`, cwd: globCwd, timeout_ms: 10_000 },
    globCwd,
  );
  return fallback;
}

async function execGrepFiles(args: ToolArgs, defaultCwd: string): Promise<string> {
  const pattern = String(args.pattern ?? "");
  const searchPath = args.path ? resolvePath(String(args.path), defaultCwd) : defaultCwd;
  const glob = args.glob ? String(args.glob) : "";
  const maxResults = typeof args.max_results === "number" ? args.max_results : 50;

  // Prefer ripgrep if available, fall back to grep
  const globFlag = glob ? `--glob '${glob}'` : "";
  const rgCommand = `rg -n --max-count ${maxResults} ${globFlag} '${pattern.replace(/'/g, "'\\''")}' '${searchPath}' 2>/dev/null`;
  const grepGlobFlag = glob ? `--include='${glob}'` : "";
  const grepCommand = `grep -rn ${grepGlobFlag} -m ${maxResults} '${pattern.replace(/'/g, "'\\''")}' '${searchPath}' 2>/dev/null`;

  const result = await execRunCommand(
    { command: `${rgCommand} || ${grepCommand}`, timeout_ms: 15_000 },
    defaultCwd,
  );
  return result;
}

async function execListDirectory(args: ToolArgs, defaultCwd: string): Promise<string> {
  const dirPath = args.path ? resolvePath(String(args.path), defaultCwd) : defaultCwd;
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const lines = entries.map((entry) => {
    const type = entry.isDirectory() ? "dir" : entry.isSymbolicLink() ? "link" : "file";
    return `[${type}] ${entry.name}`;
  });
  return lines.join("\n") || "(empty directory)";
}

export function expandPaperclipEnvVars(command: string, env?: Record<string, string>): string {
  if (!env) return command;
  return command.replace(
    /\$\{(PAPERCLIP_[A-Za-z0-9_]*)\}|\$(PAPERCLIP_[A-Za-z0-9_]*)/g,
    (match, braced, bare) => {
      const name = braced || bare;
      return env[name] ?? match;
    },
  );
}

function expandEnvVars(str: string, runtimeEnv?: Record<string, string>): string {
  return str.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
    (_, braced, bare) => {
      const name = braced || bare;
      return runtimeEnv?.[name] ?? process.env[name] ?? "";
    },
  );
}

async function execHttpRequest(args: ToolArgs, runtimeEnv?: Record<string, string>): Promise<string> {
  const url = expandEnvVars(String(args.url ?? ""), runtimeEnv);
  const method = String(args.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = {};
  if (args.headers && typeof args.headers === "object") {
    for (const [k, v] of Object.entries(args.headers as Record<string, unknown>)) {
      headers[k] = expandEnvVars(String(v), runtimeEnv);
    }
  }
  const body = args.body ? expandEnvVars(String(args.body), runtimeEnv) : undefined;

  // Auto-set Content-Type for JSON bodies -- models rarely include it
  if (body && !headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method,
    headers,
    body: method !== "GET" && method !== "HEAD" ? body : undefined,
  });

  const responseBody = await response.text();
  return truncate(
    `HTTP ${response.status} ${response.statusText}\n` +
      `Headers: ${JSON.stringify(Object.fromEntries(response.headers.entries()))}\n\n` +
      responseBody,
  );
}

// ---------------------------------------------------------------------------
// HTML-to-text conversion (zero dependencies)
// ---------------------------------------------------------------------------

function htmlToReadableText(html: string): string {
  let text = html;

  // Remove script, style, nav, footer, header tags and their content
  text = text.replace(/<(script|style|nav|footer|header|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, "");

  // Remove HTML comments
  text = text.replace(/<!--[\s\S]*?-->/g, "");

  // Convert common block elements to newlines
  text = text.replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article)>/gi, "\n");
  text = text.replace(/<(br|hr)\s*\/?>/gi, "\n");
  text = text.replace(/<li[^>]*>/gi, "- ");

  // Convert headings to markdown-style headers
  text = text.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, content: string) => {
    return "\n" + "#".repeat(Number(level)) + " " + content.trim() + "\n";
  });

  // Strip all remaining tags
  text = text.replace(/<[^>]+>/g, "");

  // Decode common HTML entities
  text = text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));

  // Collapse whitespace
  text = text.replace(/[ \t]+/g, " ");
  text = text.replace(/\n{3,}/g, "\n\n");
  text = text.trim();

  return text;
}

// ---------------------------------------------------------------------------
// Web search (DuckDuckGo HTML scraping -- no API key needed)
// ---------------------------------------------------------------------------

async function execWebSearch(args: ToolArgs): Promise<string> {
  const query = String(args.query ?? "");
  const maxResults = Math.min(typeof args.max_results === "number" ? args.max_results : 5, 10);

  if (!query) return "Error: query is required";

  try {
    const encodedQuery = encodeURIComponent(query);
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodedQuery}`, {
      method: "POST",
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: `q=${encodedQuery}`,
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      return `Error: DuckDuckGo returned ${response.status} ${response.statusText}`;
    }

    const html = await response.text();

    // Parse result links and snippets from DDG HTML
    const results: Array<{ title: string; url: string; snippet: string }> = [];

    // Match result blocks: <a class="result__a" href="...">title</a> and <a class="result__snippet">snippet</a>
    const resultPattern = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetPattern = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    const links: Array<{ url: string; title: string }> = [];
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = resultPattern.exec(html)) !== null) {
      let url = linkMatch[1] ?? "";
      const title = (linkMatch[2] ?? "").replace(/<[^>]+>/g, "").trim();

      // DDG wraps URLs in a redirect -- extract the actual URL
      const uddgMatch = url.match(/uddg=([^&]+)/);
      if (uddgMatch) {
        url = decodeURIComponent(uddgMatch[1]!);
      }

      if (title && url) links.push({ url, title });
    }

    const snippets: string[] = [];
    let snippetMatch: RegExpExecArray | null;
    while ((snippetMatch = snippetPattern.exec(html)) !== null) {
      snippets.push((snippetMatch[1] ?? "").replace(/<[^>]+>/g, "").trim());
    }

    for (let i = 0; i < Math.min(links.length, maxResults); i++) {
      results.push({
        title: links[i]!.title,
        url: links[i]!.url,
        snippet: snippets[i] ?? "",
      });
    }

    if (results.length === 0) {
      return `No results found for: "${query}"`;
    }

    const formatted = results
      .map((r, i) => `${i + 1}. **${r.title}**\n   URL: ${r.url}\n   ${r.snippet}`)
      .join("\n\n");

    return `## Search results for: "${query}"\n\n${formatted}`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `Error searching: ${message}`;
  }
}

// ---------------------------------------------------------------------------
// Web fetch (URL -> readable text)
// ---------------------------------------------------------------------------

async function execWebFetch(args: ToolArgs): Promise<string> {
  const url = String(args.url ?? "");
  const maxLength = typeof args.max_length === "number" ? args.max_length : 20_000;

  if (!url) return "Error: url is required";

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PaperclipBot/1.0)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      return `Error: HTTP ${response.status} ${response.statusText}`;
    }

    const contentType = response.headers.get("content-type") ?? "";
    const body = await response.text();

    // Plain text or JSON -- return as-is
    if (contentType.includes("text/plain") || contentType.includes("application/json")) {
      return truncate(body.slice(0, maxLength));
    }

    // HTML -- convert to readable text
    const text = htmlToReadableText(body);
    return truncate(text.slice(0, maxLength));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `Error fetching ${url}: ${message}`;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const FALLBACK_WORKSPACE_BLOCKED_MSG =
  "BLOCKED: This tool is disabled because you are running in a fallback workspace " +
  "(no project workspace or adapterConfig.cwd configured). " +
  "Do NOT attempt to create files or modify this directory. " +
  "Instead, use http_request to call the Paperclip API and report this configuration error " +
  "in your issue comment, then exit the heartbeat.";

const DANGEROUS_COMMAND_PATTERNS = [
  /\bnpm\s+init\b/,
  /\bnpm\s+install\b/,
  /\bpnpm\s+init\b/,
  /\byarn\s+init\b/,
  /\bgit\s+init\b/,
  /\bmkdir\b/,
  /\btouch\b/,
  /\bpip\s+install\b/,
];

export async function executeTool(
  name: string,
  args: ToolArgs,
  cwd: string,
  env?: Record<string, string>,
  options?: { readOnly?: boolean },
): Promise<string> {
  const readOnly = options?.readOnly ?? false;

  // Block destructive tools in fallback workspaces
  if (readOnly) {
    if (name === "write_file" || name === "edit_file") {
      return FALLBACK_WORKSPACE_BLOCKED_MSG;
    }
    if (name === "run_command") {
      const cmd = typeof args.command === "string" ? args.command : "";
      const isDangerous = DANGEROUS_COMMAND_PATTERNS.some((p) => p.test(cmd));
      if (isDangerous) {
        return `BLOCKED: Command "${cmd}" is not allowed in a fallback workspace. ` +
          "Report this workspace configuration error via the Paperclip API and exit.";
      }
    }
  }

  try {
    switch (name) {
      case "read_file":
        return await execReadFile(args, cwd);
      case "write_file":
        return await execWriteFile(args, cwd);
      case "edit_file":
        return await execEditFile(args, cwd);
      case "run_command":
        return await execRunCommand(args, cwd, env);
      case "glob_files":
        return await execGlobFiles(args, cwd);
      case "grep_files":
        return await execGrepFiles(args, cwd);
      case "list_directory":
        return await execListDirectory(args, cwd);
      case "http_request":
        return await execHttpRequest(args, env);
      case "web_search":
        return await execWebSearch(args);
      case "web_fetch":
        return await execWebFetch(args);
      default:
        return `Error: unknown tool "${name}"`;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `Error executing ${name}: ${message}`;
  }
}
