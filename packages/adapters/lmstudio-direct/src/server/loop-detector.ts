import { createHash } from "node:crypto";

export const FINGERPRINT_LOOP_THRESHOLD = 3;
export const NO_PROGRESS_THRESHOLD = 5;

export class LoopDetector {
  private consecutiveFingerprints = 0;
  private lastFingerprint: string | null = null;
  private turnsWithoutApiCall = 0;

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
   * Check if the agent has gone N consecutive turns without making a Paperclip API call.
   * Call once per turn after all tool calls have executed.
   * `hadApiCall` should be true if any tool call in this turn was an http_request to the Paperclip API URL.
   */
  checkProgress(hadApiCall: boolean): "no_progress" | "ok" {
    if (hadApiCall) {
      this.turnsWithoutApiCall = 0;
    } else {
      this.turnsWithoutApiCall++;
    }
    return this.turnsWithoutApiCall >= NO_PROGRESS_THRESHOLD ? "no_progress" : "ok";
  }
}
