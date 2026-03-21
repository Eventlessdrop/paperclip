# RenAI Goal Hierarchy Redesign -- Design Spec

## Problem

RenAI's current goal hierarchy is too vague for autonomous operation. "Launch RenAI MVP" is a slogan, not DNA. The Paperclip playbook (Day 3, Day 5) requires specific, measurable goals that cascade context to every issue. Additionally, marketing/discovery is treated as a late-stage phase when it should run in parallel from day one. There is no QA framework.

## Product Vision

RenAI is a LINE-based relationship readiness coach for the Japanese dating market. The target audience is Japanese young adults (18-30) who use matchmakers (結婚相談所) and dating apps but lack the interpersonal skills to build real relationships. RenAI provides a judgment-free practice space using the san-dan-ronbo coaching methodology (observation -> inference -> alternative).

## Revised Company Goal

**Old:** "Launch RenAI MVP"

**New:** "Ship a LINE-based relationship readiness coach for the Japanese dating market. 5 coaching scenarios, Stripe billing, deployed to Vercel. Organic content pipeline producing weekly Note.com articles and daily tweets from week 1. SEO-optimized landing page ranking for Japanese relationship coaching keywords. 100 beta users within 30 days of product completion."

## Goal Hierarchy

### Track A: Product (sequential)

**A1. Infrastructure & Deploy** (active)
- Next.js 15 + Supabase deployed to Vercel
- LINE Messaging API webhook connected
- CI/CD: branch push -> Vercel preview deploy -> test suite
- Success criteria: `pnpm build` passes, LINE webhook receives messages, preview URLs work

**A2. Coaching Engine** (depends on A1)
- 5 relationship scenarios using san-dan-ronbo methodology:
  1. Building confidence + self-introduction practice (自己紹介)
  2. First date conversation simulation
  3. Expressing feelings / handling rejection (告白/断り)
  4. Reading social cues in Japanese culture (空気を読む)
  5. Navigating conflict in a new relationship
- Gemini 2.5 Flash as coaching LLM
- Conversation state management in Supabase
- 7-day auto-delete for privacy
- Success criteria: All 5 scenarios completable via LINE, natural Japanese conversation

**A3. Billing** (depends on A2)
- Stripe integration
- Free trial: 3 coaching sessions
- Paid tier: monthly subscription
- Success criteria: User can subscribe and access paid scenarios via LINE

### Track B: Discovery (starts immediately, parallel with Track A)

**B1. SEO Foundation** (active from day 1)
- Keyword research for Japanese relationship coaching terms (恋愛 練習, デート 会話, コミュ障 克服, 婚活 準備)
- Landing page optimized for target keywords
- Schema.org structured data (FAQ, Service, Organization)
- AEO-ready content: Q&A format, citeable passages, authoritative tone
- Success criteria: Landing page indexed by Google, appearing in search for 3+ target keywords

**B2. Content Pipeline** (active from day 1)
- Note.com articles: 2 per week on relationship topics (NOT product pitches -- genuine advice)
- Twitter/X: daily tweets with relationship insights + LINE friend-add link
- Content calendar maintained by CMO
- All content reviewed by Japanese QA before publishing
- Success criteria: 8+ Note.com articles published, 60+ tweets posted, measurable traffic to landing page

**B3. LINE Presence** (depends on A1)
- Official Account optimization (profile, description, keywords)
- Rich menu with scenario selection
- Welcome message funnel: greeting -> scenario preview -> try free session
- Success criteria: LINE Official Account live and discoverable

**B4. Community Seeding** (stretch goal, depends on B2)
- Identify relevant Japanese communities (Reddit r/japanlife, HelloTalk, language exchange groups)
- Produce helpful content that naturally links to RenAI
- Success criteria: 3+ community posts with engagement

### Track C: Quality (parallel with both tracks)

**C1. Software QA**
- Unit tests for coaching engine (scenario routing, conversation state, billing)
- Integration tests for LINE webhook handling, Stripe webhooks
- E2E tests via Playwright (friend-add -> scenario -> conversation -> billing)
- CI gate: no merge without green checks on preview deploy
- Success criteria: 80%+ code coverage on coaching engine, zero failing tests

**C2. Japanese Language QA**
- Every user-facing string reviewed by Japanese QA agent
- Automated lint for common machine-translation patterns
- Glossary enforcement (consistent terminology)
- Cultural audit: appropriate 敬語/タメ語 usage, 告白 timing, social norms
- Success criteria: Zero reported language errors in production

**C3. SEO/AEO QA**
- Google Search Console monitoring for indexation and crawl errors
- Weekly keyword ranking checks
- Structured data validation (schema.org)
- AEO readiness: content structured for AI citation
- Broken link monitoring on all published content
- Success criteria: All pages indexed, no crawl errors, structured data valid

**C4. Coaching QA**
- Each scenario tested end-to-end with realistic user inputs
- Empathy check: bot responds with warmth, not clinical detachment
- Edge cases: user distress, off-topic, slang/dialect
- 7-day auto-delete verification
- Success criteria: All 5 scenarios pass walk-through with Japanese QA sign-off

## Per-Agent Goals

| Agent | Goal | Primary Track |
|-------|------|--------------|
| CEO | Orchestrate all 3 tracks. Ensure no worker idle. Submit strategic changes for board approval. | All |
| Founding Engineer | Deploy infrastructure, implement coaching engine, set up CI/CD with Vercel previews. | A |
| CMO | Design organic acquisition funnel. SEO keyword strategy. Content calendar. Track metrics. | B |
| Content Writer | Produce 2 Note.com articles + 10 tweets per week. All linking to LINE friend-add. | B |
| Japanese QA | Zero language errors in production. Cultural accuracy on all scenarios and content. | C |
| Coaching Designer | Design 5 relationship scenarios with conversation flows. Test for empathy and cultural fit. | A2 + C4 |

## Governance

- **Board approval required** for: new sub-goals, priority changes, agent hires, strategic pivots
- **Day-to-day autonomous** for: issue creation, delegation, content publishing
- **QA gate** on all user-facing content: Japanese QA must review before publish/deploy
- CEO submits strategic plans via Paperclip approval system; Jason approves/rejects

## Implementation Notes

This spec covers the GOAL HIERARCHY and COMPANY STRUCTURE changes needed in Paperclip. Implementation involves:

1. **Update company goal** via Paperclip API: PATCH company description with new mission
2. **Restructure goals**: Create new sub-goals for Tracks B and C, update existing Track A goals with success criteria
3. **Add per-agent goals**: Create agent-level goals linked to each agent
4. **Update CEO HEARTBEAT.md**: Reference the new goal hierarchy and track structure
5. **Update agent instruction files**: Each agent needs to know their specific goal and track
6. **Enable board approval**: Set `requireBoardApprovalForNewAgents: true` on RenAI company
7. **Configure heartbeats**: Ensure CMO and Content Writer heartbeats are active (they should be creating content now, not waiting)

## What This Does NOT Cover

- Actual product implementation (Next.js code, LINE bot logic, Stripe integration)
- Content creation (articles, tweets)
- Specific SEO keyword lists (CMO agent should research these)
- Community seeding implementation details (stretch goal)
