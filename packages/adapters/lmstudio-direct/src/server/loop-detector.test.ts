import { describe, expect, it } from "vitest";
import { LoopDetector, FINGERPRINT_LOOP_THRESHOLD, NO_PROGRESS_THRESHOLD } from "./loop-detector.js";

describe("LoopDetector", () => {
  describe("checkFingerprint", () => {
    it("returns ok on first call", () => {
      const detector = new LoopDetector();
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("ok");
    });

    it("returns warning on second identical call", () => {
      const detector = new LoopDetector();
      detector.checkFingerprint("read_file", { path: "/a" });
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("warning");
    });

    it("returns loop on third consecutive identical call", () => {
      const detector = new LoopDetector();
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("loop");
    });

    it("resets counter when a different tool call appears", () => {
      const detector = new LoopDetector();
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      // Different tool call should reset counter
      expect(detector.checkFingerprint("run_command", { command: "ls" })).toBe("ok");
    });

    it("returns warning on second identical call after reset from different tool", () => {
      const detector = new LoopDetector();
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      // Different tool resets counter
      detector.checkFingerprint("run_command", { command: "ls" });
      // Same original tool again -- counter starts fresh at 1
      detector.checkFingerprint("read_file", { path: "/a" });
      // 2nd consecutive identical call returns warning
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("warning");
    });

    it("treats different args as different fingerprints", () => {
      const detector = new LoopDetector();
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      // Different args = different fingerprint = resets counter
      expect(detector.checkFingerprint("read_file", { path: "/b" })).toBe("ok");
    });

    it("triggers loop exactly at FINGERPRINT_LOOP_THRESHOLD", () => {
      const detector = new LoopDetector();
      // 1st call = ok, 2nd call (THRESHOLD-1) = warning, THRESHOLD-th call = loop
      expect(detector.checkFingerprint("tool", { x: 1 })).toBe("ok");
      expect(detector.checkFingerprint("tool", { x: 1 })).toBe("warning");
      expect(detector.checkFingerprint("tool", { x: 1 })).toBe("loop");
    });

    it("returns ok, warning, loop in sequence for 3 consecutive identical calls", () => {
      const detector = new LoopDetector();
      expect(detector.checkFingerprint("read_file", { path: "/test" })).toBe("ok");
      expect(detector.checkFingerprint("read_file", { path: "/test" })).toBe("warning");
      expect(detector.checkFingerprint("read_file", { path: "/test" })).toBe("loop");
    });

    it("warning return value allows blocking before execution", () => {
      // Documents the D-09 contract: callers should use "warning" to skip tool execution
      const detector = new LoopDetector();
      detector.checkFingerprint("http_request", { url: "/api/issues" });
      const result = detector.checkFingerprint("http_request", { url: "/api/issues" });
      // "warning" signals that the caller should NOT execute the tool
      // and should return a synthetic result instead
      expect(result).toBe("warning");
      expect(result).not.toBe("ok"); // Explicitly: this is NOT "ok" -- execution must be blocked
    });
  });

  describe("checkProgress", () => {
    it("returns ok on first call with no API call", () => {
      const detector = new LoopDetector();
      expect(detector.checkProgress(false)).toBe("ok");
    });

    it("returns ok after 4 consecutive turns without API call", () => {
      const detector = new LoopDetector();
      for (let i = 0; i < 4; i++) {
        expect(detector.checkProgress(false)).toBe("ok");
      }
    });

    it("returns no_progress after 5 consecutive turns without API call", () => {
      const detector = new LoopDetector();
      for (let i = 0; i < 4; i++) {
        detector.checkProgress(false);
      }
      expect(detector.checkProgress(false)).toBe("no_progress");
    });

    it("returns ok when hadApiCall is true", () => {
      const detector = new LoopDetector();
      expect(detector.checkProgress(true)).toBe("ok");
    });

    it("resets counter when hadApiCall is true", () => {
      const detector = new LoopDetector();
      // 4 turns without API call
      for (let i = 0; i < 4; i++) {
        detector.checkProgress(false);
      }
      // API call resets counter
      detector.checkProgress(true);
      // 4 more turns without API call -- should still be ok
      for (let i = 0; i < 4; i++) {
        expect(detector.checkProgress(false)).toBe("ok");
      }
    });

    it("triggers no_progress after reset followed by 5 more false calls", () => {
      const detector = new LoopDetector();
      for (let i = 0; i < 4; i++) {
        detector.checkProgress(false);
      }
      detector.checkProgress(true); // reset
      for (let i = 0; i < 4; i++) {
        detector.checkProgress(false);
      }
      expect(detector.checkProgress(false)).toBe("no_progress");
    });

    it("triggers no_progress exactly at NO_PROGRESS_THRESHOLD", () => {
      const detector = new LoopDetector();
      for (let i = 0; i < NO_PROGRESS_THRESHOLD - 1; i++) {
        expect(detector.checkProgress(false)).toBe("ok");
      }
      expect(detector.checkProgress(false)).toBe("no_progress");
    });
  });

  describe("interaction", () => {
    it("fingerprint and progress checks are independent", () => {
      const detector = new LoopDetector();
      // Trigger fingerprint loop
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("loop");

      // Progress counter should still be at 0 (unchanged by fingerprint)
      expect(detector.checkProgress(false)).toBe("ok");
    });

    it("progress loop does not affect fingerprint counter", () => {
      const detector = new LoopDetector();
      // Trigger no_progress
      for (let i = 0; i < NO_PROGRESS_THRESHOLD; i++) {
        detector.checkProgress(false);
      }

      // Fingerprint counter should still be fresh
      detector.checkFingerprint("read_file", { path: "/a" });
      detector.checkFingerprint("read_file", { path: "/a" });
      expect(detector.checkFingerprint("read_file", { path: "/a" })).toBe("loop");
    });
  });

  describe("threshold constants", () => {
    it("FINGERPRINT_LOOP_THRESHOLD is 3", () => {
      expect(FINGERPRINT_LOOP_THRESHOLD).toBe(3);
    });

    it("NO_PROGRESS_THRESHOLD is 5", () => {
      expect(NO_PROGRESS_THRESHOLD).toBe(5);
    });
  });
});
