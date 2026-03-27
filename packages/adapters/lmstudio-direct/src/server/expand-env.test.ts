import { describe, expect, it } from "vitest";
import { expandPaperclipEnvVars } from "./tools.js";

describe("expandPaperclipEnvVars", () => {
  it("expands bare $PAPERCLIP_API_URL in command", () => {
    const result = expandPaperclipEnvVars(
      "curl $PAPERCLIP_API_URL/api/agents/me",
      { PAPERCLIP_API_URL: "http://127.0.0.1:3100" },
    );
    expect(result).toBe("curl http://127.0.0.1:3100/api/agents/me");
  });

  it("expands braced ${PAPERCLIP_API_URL} in command", () => {
    const result = expandPaperclipEnvVars(
      "curl ${PAPERCLIP_API_URL}/api/agents/me",
      { PAPERCLIP_API_URL: "http://127.0.0.1:3100" },
    );
    expect(result).toBe("curl http://127.0.0.1:3100/api/agents/me");
  });

  it("expands inside single quotes (the whole point -- quoting irrelevant)", () => {
    const result = expandPaperclipEnvVars(
      "curl '$PAPERCLIP_API_URL/api/agents/me'",
      { PAPERCLIP_API_URL: "http://127.0.0.1:3100" },
    );
    expect(result).toBe("curl 'http://127.0.0.1:3100/api/agents/me'");
  });

  it("does NOT expand non-PAPERCLIP vars like $HOME", () => {
    const result = expandPaperclipEnvVars(
      "ls $HOME",
      { PAPERCLIP_API_URL: "http://127.0.0.1:3100", HOME: "/Users/jason" },
    );
    expect(result).toBe("ls $HOME");
  });

  it("expands PAPERCLIP_API_KEY in Authorization header", () => {
    const result = expandPaperclipEnvVars(
      'curl -H "Authorization: Bearer $PAPERCLIP_API_KEY"',
      { PAPERCLIP_API_KEY: "eyJ123", PAPERCLIP_API_URL: "http://127.0.0.1:3100" },
    );
    expect(result).toBe('curl -H "Authorization: Bearer eyJ123"');
  });

  it("expands multiple PAPERCLIP_* vars in the same command", () => {
    const result = expandPaperclipEnvVars(
      'curl -H "Authorization: Bearer $PAPERCLIP_API_KEY" $PAPERCLIP_API_URL/api/agents/me',
      { PAPERCLIP_API_KEY: "eyJ123", PAPERCLIP_API_URL: "http://127.0.0.1:3100" },
    );
    expect(result).toBe(
      'curl -H "Authorization: Bearer eyJ123" http://127.0.0.1:3100/api/agents/me',
    );
  });

  it("captures longest match (no partial match of $PAPERCLIP_API against $PAPERCLIP_API_URL)", () => {
    const result = expandPaperclipEnvVars(
      "echo $PAPERCLIP_API_URL",
      { PAPERCLIP_API_URL: "http://127.0.0.1:3100", PAPERCLIP_API: "should-not-match" },
    );
    expect(result).toBe("echo http://127.0.0.1:3100");
  });

  it("returns command unchanged if extraEnv is undefined", () => {
    const result = expandPaperclipEnvVars("curl $PAPERCLIP_API_URL/api/agents/me");
    expect(result).toBe("curl $PAPERCLIP_API_URL/api/agents/me");
  });

  it("returns command unchanged if extraEnv has no PAPERCLIP_* keys", () => {
    const result = expandPaperclipEnvVars(
      "curl $PAPERCLIP_API_URL/api/agents/me",
      { HOME: "/Users/jason" },
    );
    expect(result).toBe("curl $PAPERCLIP_API_URL/api/agents/me");
  });
});
