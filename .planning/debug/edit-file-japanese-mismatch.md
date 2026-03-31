---
status: awaiting_human_verify
trigger: "edit_file tool fails on Japanese text files, causing JQA agent to loop and get killed"
created: 2026-03-27T00:00:00Z
updated: 2026-03-27T00:05:00Z
---

## Current Focus

hypothesis: CONFIRMED - LLM inserts ASCII spaces (0x20) at CJK-Latin script boundaries that don't exist in the file
test: Implemented CJK-boundary normalization fallback + line-range edit mode
expecting: Agent should now succeed on mixed Japanese/English text edits
next_action: Human verification that fix works in next JQA agent run

## Symptoms

expected: edit_file should find and replace Japanese text that the agent can see via grep
actual: edit_file fails 6 times with "old_string not found" even though grep shows the text exists
errors: "Error: old_string not found in /Users/jasoneveraert/Projects/renai/src/lib/coaching.ts"
reproduction: JQA agent tries to replace Japanese text containing mixed English "Reading" word
started: Run 6c4766c5, agent session lms-mnczw2j1-3p11qf

## Eliminated

- hypothesis: Unicode NFC vs NFD normalization causing mismatch
  evidence: Hex dump shows all Japanese characters are identical bytes between model and file. The text is NFC-normalized on both sides.
  timestamp: 2026-03-27T00:03:00Z

- hypothesis: Fullwidth vs halfwidth character differences
  evidence: Both model and file use identical fullwidth parentheses (U+FF08, U+FF09). No halfwidth substitution observed.
  timestamp: 2026-03-27T00:03:00Z

## Evidence

- timestamp: 2026-03-27T00:01:00Z
  checked: Log file for edit_file attempts
  found: Agent made 6 edit_file calls, all failed. Grep on line 79 shows actual text is "をReadingし" (no spaces). Agent sent " Reading " (with spaces in early attempts), then claims to try without spaces but the JSON shows spaces still present in old_string.
  implication: Model cannot faithfully reproduce the exact byte sequence of mixed Japanese/English text

- timestamp: 2026-03-27T00:02:00Z
  checked: edit_file implementation in tools.ts lines 248-263
  found: Uses exact string comparison via content.split(oldStr). No Unicode normalization. Pure JavaScript string equality.
  implication: Any byte-level difference -- including fullwidth/halfwidth, NFC/NFD, or whitespace -- causes failure

- timestamp: 2026-03-27T00:03:00Z
  checked: Exact bytes from all 6 edit_file attempts in log
  found: EVERY attempt has hex "e38292 20 52656164696e67 20 e38197" -- that is "を [SPACE] Reading [SPACE] し". File has "e38292 52656164696e67 e38197" -- "をReadingし" with NO spaces. The model ALWAYS inserts ASCII 0x20 at CJK-to-Latin and Latin-to-CJK transitions.
  implication: This is an LLM tokenization/generation artifact. The model "thinks" there should be a word boundary space when switching between scripts. The edit_file tool must tolerate this.

- timestamp: 2026-03-27T00:04:00Z
  checked: Grep output vs edit attempt
  found: Despite seeing "をReadingし" (no spaces) in its own grep output on line 79, the model still generated old_string with spaces on lines 80-93. The model saw the correct text but could not reproduce it.
  implication: This is not a reading problem but a generation problem. The model cannot output CJK-Latin transitions without inserting spaces, even when given the exact text. This will happen on every similar edit.

- timestamp: 2026-03-27T00:05:00Z
  checked: Fix implementation and test results
  found: Implemented 3-tier matching (exact -> CJK-boundary normalization -> NFC normalization) plus line-range fallback mode. 20 new tests + 49 existing tests all pass (69/69).
  implication: Fix handles the exact scenario from the log and edge cases in both directions.

## Resolution

root_cause: The Qwen3 LLM inserts ASCII space characters (0x20) at CJK-to-Latin and Latin-to-CJK script boundaries when generating text, even when reproducing text it can see correctly. The edit_file tool used exact byte comparison (String.split), so any difference -- including these inserted spaces -- caused "old_string not found". This is an LLM generation artifact, not a Unicode encoding issue.

fix: Added 3-tier fallback matching to execEditFile in tools.ts. (1) Try exact match (existing behavior). (2) If exact fails, normalize CJK-Latin boundary spaces in both file content and old_string, then build a flexible regex that allows optional whitespace at script boundaries to find the actual text in the original file. (3) If that fails, try Unicode NFC normalization. Also added a line-range edit mode (line_start + line_end + new_string) as a last-resort alternative that skips string matching entirely. Error message updated to guide agents toward line-range mode when all matching fails.

verification: 20 new vitest tests covering: exact match (no regression), CJK-boundary model-adds-spaces, CJK-boundary model-omits-spaces, no false positive on pure English, line-range single line, line-range multi-line, invalid range rejection, file-length validation. All 69 tests pass (49 existing + 20 new).

files_changed:
- packages/adapters/lmstudio-direct/src/server/tools.ts
- packages/adapters/lmstudio-direct/src/server/edit-file.test.ts
