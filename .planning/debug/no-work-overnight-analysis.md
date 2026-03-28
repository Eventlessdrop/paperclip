---
status: diagnosed
trigger: "Investigate why 26 (actual: 20) out of 50 overnight runs exited with no_work despite 10 active issues existing"
created: 2026-03-29T07:00:00+09:00
updated: 2026-03-29T07:00:00+09:00
---

## Current Focus

hypothesis: no_work is CORRECT behavior for CMO/Content Writer/Coaching Designer (zero assigned issues). The problem is upstream -- CoS is stuck in max_retries backoff and cannot delegate work.
test: verified via database queries
expecting: confirmed
next_action: report findings

## Symptoms

expected: Agents should execute meaningful work during overnight runs
actual: 20 of 50 runs (40%) exit with no_work error code
errors: error_code=no_work on heartbeat_runs
reproduction: Any timer cycle for CMO, Content Writer, Coaching Designer
started: Overnight run 2026-03-28/29

## Eliminated

- hypothesis: The no_work pre-check is too aggressive and filtering out agents with work
  evidence: The 3 agents getting no_work (CMO, Content Writer, Coaching Designer) have genuinely 0 assigned active issues. Pre-check is correct.
  timestamp: 2026-03-29T07:00:00+09:00

- hypothesis: ACTIVE_ISSUE_STATUSES_FOR_PRECHECK is missing a status that should count
  evidence: It includes backlog, todo, in_progress, in_review, blocked -- all the non-terminal statuses. This is correct.
  timestamp: 2026-03-29T07:00:00+09:00

- hypothesis: CEO/CoS exemption is not working
  evidence: CEO had 4 timer runs that all bypassed the pre-check (only 1 no_work from STALE-01 on a terminal assignment-triggered issue). CoS never ran (separate issue) but name "Chief of Staff" WOULD match the exemption (.includes('chief of staff')).
  timestamp: 2026-03-29T07:00:00+09:00

## Evidence

- timestamp: 2026-03-29T07:00:00+09:00
  checked: Overnight run breakdown by agent and error_code (24h window)
  found: |
    CEO:               4 successful, 1 no_work (assignment/stale issue)
    CMO:               7 no_work (all timer)
    Coaching Designer: 6 no_work (all timer)
    Content Writer:    6 no_work (all timer)
    Japanese QA:       6 successful, 1 stuck_loop
    CoS:               0 runs
    Founding Engineer: 0 runs
  implication: The 19 timer-based no_work runs are from 3 agents with zero assigned issues

- timestamp: 2026-03-29T07:00:00+09:00
  checked: Active issue assignments per agent
  found: |
    CEO:               1 assigned (REN-97)
    CMO:               0 assigned
    CoS:               7 assigned (REN-71, 73, 76, 80, 82, 90, 95)
    Coaching Designer: 0 assigned
    Content Writer:    0 assigned
    Founding Engineer: 12 assigned
    Japanese QA:       5 assigned (REN-26, 30, 31, 53, 79)
  implication: CMO, Content Writer, Coaching Designer have zero work -- no_work is correct

- timestamp: 2026-03-29T07:00:00+09:00
  checked: Unassigned active issues
  found: 16 unassigned issues exist -- REN-19, 33, 41, 44, 46, 51, 52, 54, 55, 57, 58, 59, 74, 77, 78, 92
  implication: Plenty of work exists but nobody has delegated it to these agents

- timestamp: 2026-03-29T07:00:00+09:00
  checked: CoS wakeup request history (48h)
  found: |
    4 failures (3 LM Studio crashes + 1 process lost) on 2026-03-27
    2,089 skipped wakeups with reason "backoff.max_retries"
    CoS has been stuck since 2026-03-27 ~16:05
  implication: CoS is the delegation agent and it's been dead for 38+ hours

- timestamp: 2026-03-29T07:00:00+09:00
  checked: Founding Engineer wakeup history
  found: FE has 12 assigned issues but 0 runs in 24h -- no wakeups at all
  implication: FE has work but was not triggered (last heartbeat was 2026-03-28 05:16)

- timestamp: 2026-03-29T07:00:00+09:00
  checked: Routine triggers (scheduled routines)
  found: |
    CEO: Morning Digest at 6:30 AM JST (fires correctly)
    CoS: Paperclip Optimization at 6:00 AM JST (fires but CoS can't run -- backoff)
    FE: Sentinel 4AM, Bolt 5AM, Palette 6AM (these create routine issues but FE's timer may not be running)
  implication: Routine triggers create issues but don't guarantee the agent wakes up to work them

- timestamp: 2026-03-29T07:00:00+09:00
  checked: CEO no_work run (25458a1e)
  found: Assignment-triggered for issue REN-98 (Morning Digest: 2026-03-28), status=done -- STALE-01 path
  implication: CEO's no_work is correct -- stale assignment for already-completed issue

## Resolution

root_cause: |
  The 20 no_work exits break down into two categories:

  **Category 1: Expected no_work (19 runs) -- CMO, Content Writer, Coaching Designer**
  These 3 agents have zero assigned active issues. They run on heartbeat_timer every
  ~60 minutes but the pre-check correctly detects no work and exits before invoking
  the LLM. This is the IDLE-01/02/03 system working as designed.

  The REAL problem: nobody is assigning work to them. There are 16 unassigned issues
  that could be delegated (content writing, marketing, coaching design work), but the
  Chief of Staff -- the agent responsible for delegation -- has been stuck in a
  max_retries backoff since 2026-03-27 16:05 (38+ hours). It failed 4 consecutive
  times due to LM Studio crashes and is permanently gated until human clearance.

  **Category 2: Expected no_work (1 run) -- CEO stale assignment**
  The CEO received an assignment-triggered wakeup for REN-98 which was already in
  "done" status. The STALE-01 guard correctly exited with no_work.

  **Additional findings:**
  - Founding Engineer has 12 assigned issues but 0 runs in the overnight window.
    Its last heartbeat was 2026-03-28 05:16 -- over 24h ago. This may indicate a
    separate scheduling issue or that FE's timer wakeups are getting queued behind
    other agents due to globalMaxConcurrentRuns=1.
  - The CoS backoff has no self-clearing mechanism. Once max_retries is hit,
    it stays gated forever until a human clears it via the API/UI.

fix: N/A -- this is a diagnosis
verification: N/A
files_changed: []
