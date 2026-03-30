export const type = "lmstudio_direct";
export const label = "LM Studio (direct)";
export const supportsLocalAgentJwt = true;

export const models = [
  { id: "qwen/qwen3-coder-next", label: "Qwen3 Coder (next)" },
];

export const agentConfigurationDoc = `# lmstudio_direct agent configuration

Adapter: lmstudio_direct

Calls LM Studio's OpenAI-compatible API directly with no CLI intermediary.
Dramatically reduces token overhead and latency compared to CLI-based adapters.

Core fields:
- baseUrl (string, optional): LM Studio API base URL. Defaults to "http://localhost:1234".
- model (string, optional): model identifier loaded in LM Studio (e.g. "qwen/qwen3-coder-next")
- instructionsFilePath (string, optional): absolute path to a markdown instructions file (e.g. AGENTS.md)
- cwd (string, optional): default working directory for file/command tools
- maxTurnsPerRun (number, optional): max agentic loop iterations per run. Defaults to 25.
- dangerouslySkipPermissions (boolean, optional): reserved for future use
- temperature (number, optional): sampling temperature. Defaults to 0.7.
- promptTemplate (string, optional): run prompt template with {{template}} variables
- communicationStyleFile (string, optional): path to a .md file defining communication style. If omitted, a built-in default style (modeled on Claude Opus 4.6 tone) is used.
- env (object, optional): KEY=VALUE environment variables injected into the agent context

Tools:
- The adapter provides 10 built-in tools: read_file, write_file, edit_file, run_command, glob_files, grep_files, list_directory, http_request, web_search, web_fetch.
- web_search uses DuckDuckGo (no API key needed). web_fetch strips HTML to readable text.

Operational fields:
- timeoutSec (number, optional): total run timeout in seconds (0 = no timeout)
- graceSec (number, optional): not used (no child process), reserved for compatibility

Notes:
- Cost is always reported as $0.00 (local inference).
- The adapter handles tool execution directly via Node.js (fs, child_process, fetch).
- Session continuity is supported via message history serialization.
- Thinking/reasoning blocks (<think>...</think>) are detected and logged separately.
`;
