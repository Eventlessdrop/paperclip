# Phase 18-03: n8n Workflow Modification Record

Workflow: kggR4uZQuBStBu3Z (Threads AI Generator)
Modified: 2026-04-07T13:17:27Z
Backup: /tmp/workflow_backup_pre_phase18.json

## Changes Applied

### Modified Nodes (8)
1. Expand Topic IDs -> Route + Expand Input: handles Flow 1 (topic_ids) + Flow 2 (idea)
2. Fetch Topic + Examples: alias mapping SQL for 27% previously broken topics
3. Assign Time Slot: global static data scope (was node-scoped)
4. Build Generation Prompt: post1-post4, yen rules, Chinese prohibition
5. Generate Post: max_tokens 1500->1200
6. Parse + Validate Post: Y= auto-fix, post4 validation, Chinese detection
7. Add Hashtags: post5->post4
8. Build Scheduler Payload: post1-post4, issue_id propagation
9. Build Final Response: issue_id extraction

### New Nodes (4)
1. Check Flow Type: IF node routes queue vs adhoc
2. Build Adhoc Topic: synthesizes topic from ad-hoc idea
3. Has Issue ID?: IF node for Flow 2 issue commenting
4. Comment on Paperclip Issue: PATCH /api/issues/:id

### Connections Changed
- Loop port[1] -> Check Flow Type (was: directly to Fetch Topic + Examples)
- Check Flow Type true -> Fetch Topic + Examples
- Check Flow Type false -> Build Adhoc Topic
- Build Adhoc Topic -> Assign Time Slot (same as Fetch Topic + Examples)
- Build Final Response -> Has Issue ID? (was: Respond to Webhook)
- Has Issue ID? true -> Comment on Paperclip Issue
- Has Issue ID? false -> Respond to Webhook
- Comment on Paperclip Issue -> Respond to Webhook


## Integration Test Results (Task 2)

**Test 1: Flow 1 (single topic t001)**
- Result: generated=1, failed=0
- post_log: has_p4=true, has_p5=false, yen_error=false
- Post1 preview: "If you buy a house in Japan, DO NOT follow the US 28% rule..."
- Post4 preview: "...Stay Wealthy. #PersonalFinanceJapan #MoneyInJapan"
- Publer error: backdating (time slot in past) -- expected for test runs

**Test 2: Flow 2 (ad-hoc idea)**
- Idea: "The konbini tax trap -- why buying lunch at 7-Eleven costs more than you think"
- Result: generated=1, failed=0
- post_log: has_p4=true, has_p5=false, yen_error=false
- Post1 preview: "If you buy lunch at konbini daily, DO NOT ignore the tax trap..."
- Has Issue ID? routing: null -> Respond to Webhook (correct)

**QA Check Results**
- Y= errors in new posts: 0 PASS
- post5 in new posts: 0 PASS
- post4 in educational posts: 2 PASS
- Chinese char detection: Postgres regex has false positive on emoji byte sequences (known limitation). JavaScript regex in n8n Parse + Validate correctly handles Unicode codepoints.

**Deviations Applied**
1. [Rule 1 - Bug] Fixed stale 'Expand Topic IDs' connection key after node rename
2. [Rule 1 - Bug] Fixed stale $('Expand Topic IDs') references in Assign Time Slot and Build Generation Prompt
