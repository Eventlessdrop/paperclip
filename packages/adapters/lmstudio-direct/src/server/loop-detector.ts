import { createHash } from "node:crypto";

export const FINGERPRINT_LOOP_THRESHOLD = 3;
export const NO_PROGRESS_THRESHOLD = 5;
export const ENDPOINT_REP_LOOP_THRESHOLD = 4;
export const ENDPOINT_REP_WARNING_THRESHOLD = 3;

export class LoopDetector {
  private consecutiveFingerprints = 0;
  private lastFingerprint: string | null = null;
  private turnsWithoutToolCall = 0;
  private consecutiveEndpointHits = 0;
  private lastEndpointKey: string | null = null;

  /**
   * Check if the same tool call (name + args) has been made N consecutive times.
   * Call once per tool call execution (not once per turn -- a turn may have multiple tool calls).
   * Returns "loop" when FINGERPRINT_LOOP_THRESHOLD consecutive identical fingerprints detected.
   */
  checkFingerprint(toolName: string, toolArgs: Record<string, unknown>): "loop" | "warning" | "ok" {
    const fp = createHash("sha256")
      .update(toolName + JSON.stringify(toolArgs))
      .digest("hex");
    if (fp === this.lastFingerprint) {
      this.consecutiveFingerprints++;
    } else {
      this.consecutiveFingerprints = 1;
      this.lastFingerprint = fp;
    }
    if (this.consecutiveFingerprints >= FINGERPRINT_LOOP_THRESHOLD) return "loop";
    if (this.consecutiveFingerprints === FINGERPRINT_LOOP_THRESHOLD - 1) return "warning";
    return "ok";
  }

  /**
   * Check if the agent has gone N consecutive turns without using any tool.
   * Call once per turn after all tool calls have executed.
   * `hadToolCall` should be true if the agent used any tool this turn
   * (read_file, write_file, run_command, http_request, etc.).
   *
   * Previously this only counted Paperclip API calls as progress, which
   * killed agents doing legitimate file I/O, builds, and code editing.
   */
  checkProgress(hadToolCall: boolean): "no_progress" | "ok" {
    if (hadToolCall) {
      this.turnsWithoutToolCall = 0;
    } else {
      this.turnsWithoutToolCall++;
    }
    return this.turnsWithoutToolCall >= NO_PROGRESS_THRESHOLD ? "no_progress" : "ok";
  }

  /**
   * Track repeated calls to the same HTTP endpoint regardless of body/headers.
   * For http_request: key = method + URL path (no query string).
   * For run_command: key = extracted curl URL if it's a curl command.
   * Returns "warning" at ENDPOINT_REP_WARNING_THRESHOLD hits, "loop" at ENDPOINT_REP_LOOP_THRESHOLD hits.
   */
  checkEndpointRepetition(
    toolName: string,
    toolArgs: Record<string, unknown>,
  ): "loop" | "warning" | "ok" {
    let endpointKey: string | null = null;

    if (toolName === "http_request") {
      const url = String(toolArgs.url ?? "");
      const method = String(toolArgs.method ?? "GET").toUpperCase();
      // Strip env vars but KEEP query params (sorted) so different filters
      // are treated as different endpoints. CoS legitimately queries
      // /issues?status=X, /issues?assigneeAgentId=Y, etc.
      const cleanUrl = url.replace(/\$\{?[A-Za-z_]+\}?/g, "ENVVAR");
      const [path, qs] = cleanUrl.split("?");
      const sortedQs = qs ? "?" + qs.split("&").sort().join("&") : "";
      endpointKey = method + ":" + path + sortedQs;
    } else if (toolName === "run_command") {
      const cmd = String(toolArgs.command ?? "");
      const curlMatch = cmd.match(/curl\s+.*?(https?:\/\/\S+)/);
      if (curlMatch) {
        const cleanUrl = curlMatch[1]!.replace(/\$\{?[A-Za-z_]+\}?/g, "ENVVAR").replace(/["']/g, "").split("?")[0];
        endpointKey = "curl:" + cleanUrl;
      }
    }

    if (!endpointKey) return "ok";

    if (endpointKey === this.lastEndpointKey) {
      this.consecutiveEndpointHits++;
    } else {
      this.consecutiveEndpointHits = 1;
      this.lastEndpointKey = endpointKey;
    }

    if (this.consecutiveEndpointHits >= ENDPOINT_REP_LOOP_THRESHOLD) return "loop";
    if (this.consecutiveEndpointHits >= ENDPOINT_REP_WARNING_THRESHOLD) return "warning";
    return "ok";
  }
}
