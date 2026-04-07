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

