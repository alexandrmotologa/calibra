# `calibra`: Architecture, Engineering and Vercel Deployment Master Plan

> Evidence-grounded performance review compiler, manager bias linter, and promotion calibration cockpit.
> Target positioning: Applied AI Engineer, Responsible AI / Anti-Bias Architect, HRTech Platform Engineer.
> Ecosystem synergy: Complements [hirescore](https://github.com/alexandrmotologa/hirescore) (external hiring rubrics) and [reviewforge](https://github.com/alexandrmotologa/reviewforge) (code PR review) with internal employee performance cycles, 360 synthesis, and merit calibration (0% overlap).

## 1. Executive Summary and Strategic Positioning

### 1.1 Real-World Business Problem
Biannual performance reviews and promotion cycles break down in three predictable ways across growing engineering and business teams:
1. **Recency bias and ungrounded praise/criticism:** Managers write summaries like *"acts like a natural leader"* or *"lacks executive presence"* without citing observable deliverables or dated 360 feedback, creating legal and retention disputes.
2. **Calibration inflation across departments:** Some managers grade generously (`Exceeds` for 60% of their team) while strict managers hold high performers at `Meets`, distorting merit bonuses and promotions when teams meet in calibration.
3. **Manual promotion packet assembly:** Engineering and People leads spend 15 to 20 hours per cycle digging through Jira/Linear exports, PR logs, and peer feedback documents before writing a single calibration brief.

### 1.2 Ecosystem Positioning (0% Overlap)
Comparison against companion People-Ops and engineering tooling repositories confirms zero functional overlap:
- [hirescore](https://github.com/alexandrmotologa/hirescore): Pre-hire JD rubric screening, candidate CV quote verification, and interview scheduling.
- [offerbench](https://github.com/alexandrmotologa/offerbench): Pre-signature compensation band governance, pay compression detection, and gross-to-net total-rewards offer modeling.
- [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot): Post-acceptance single-hire onboarding, leave overlap analysis, and employee offboarding liquidation.
- [payrollguard](https://github.com/alexandrmotologa/payrollguard): Monthly payroll run variance auditing and pre-disbursement bank anomaly detection.
- [shiftpilot](https://github.com/alexandrmotologa/shiftpilot) and [relocpilot](https://github.com/alexandrmotologa/relocpilot): Workforce shift scheduling and cross-border relocation checklists.
- [reviewforge](https://github.com/alexandrmotologa/reviewforge): Automated source-code pull-request AST review and OWASP scanning.
- `calibra` (this project): Internal **employee performance review compiler and promotion calibration workspace**. It maps delivery logs and 360 peer snippets to role competency matrices via verified verbatim quotes, flags vague or biased phrasing deterministically, computes manager calibration Z-scores to detect rating inflation or deflation, and balances merit and promotion budgets under committee approval.

### 1.3 Portfolio, GitHub and LinkedIn Positioning
- GitHub metadata coupling (12 topics across 4 dimensions):
  - Primary Domain: `performance-management`, `hr-tech`, `calibration-engine`, `people-ops`
  - Protocols / Formats: `csv-ingestion`, `markdown-packet`, `json-schema`
  - Engineering Patterns: `evidence-grounded-ai`, `anti-bias-linting`, `human-in-the-loop`
  - Stack / Category: `nextjs`, `typescript`, `supabase`
- 90-second demo hook: Upload delivery logs + peer 360 notes (`CSV/TXT/MD`), see `calibra` map every competency claim to exact verbatim source quotes, trigger the **Anti-Bias & Specificity Linter** blocking vague traits like *"rockstar"* or *"needs more presence"*, spot a manager with `+1.6 sigma` rating inflation in the Calibration Matrix, and lock the signed Promotion Packet + Merit Allocation.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|             Intake Layer (Delivery Logs + 360 Peer Notes)             |
|   CSV / TXT / MD Upload  +  Role Competency Ladder (L3 -> L6)         |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|            Evidence Compiler & Anti-Bias Linter Pipeline              |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Evidence Grounding Engine   |---->| Deterministic Bias &        |  |
|  | - Gemini Server / BYOK +    |     | Vagueness Linter            |  |
|  |   deterministic NLP match   |     | - Trait vs. behavior check  |  |
|  | - Verbatim substring verify |     | - Gendered/vague flags      |  |
|  +-----------------------------+     | - Evidence density score    |  |
|                                      +-----------------------------+  |
|                                                    |                  |
|                                                    v                  |
|  +-----------------------------------------------------------------+  |
|  |       Manager Calibration Z-Score & Merit Pool Allocator        |  |
|  |  - Cross-team rating distribution & leniency/severity Z-score   |  |
|  |  - Budget-capped merit % + promotion floor solver               |  |
|  +-----------------------------------------------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  Calibration Committee Sign |
|  - Isolated calibra_*         |         |  - Override / Lock Ratings  |
|    tables with RLS enabled    |         |  - A4 Promotion Packet      |
|  - Audit Trail & Webhooks     |         |  - HRIS Merit CSV Export    |
+-------------------------------+         +-----------------------------+
```

## 3. Mathematical, Algorithmic and Domain Rules

### 3.1 Verbatim Evidence Grounding Invariant
- Every competency claim (`Execution`, `System Design`, `Cross-Team Impact`, `Mentorship`, `Reliability`) must attach at least one `evidenceQuote` copied verbatim from uploaded delivery logs or 360 peer snippets.
- Substring verification normalizes Unicode (NFKC, diacritics, curly quotes, whitespace) and verifies exact containment in the ingested source text. Quotes shorter than 12 characters or 3 words are rejected so single tokens cannot bypass verification. Any AI-generated claim without a verified substring match is flagged `UNVERIFIED_CLAIM` and cannot count toward `Promotion Ready`.
- Date anchoring validates an ISO date (`YYYY-MM-DD`), quarter (`Q1-Q4 202x`), or month-year marker in the claim date or matched source line.

### 3.2 Deterministic Anti-Bias and Vagueness Linter
Runs locally in TypeScript alongside optional AI phrasing suggestions:
- Scans manager narratives against categorized bias and vagueness lexicons:
  1. **Unmeasurable personality traits:** `"rockstar"`, `"ninja"`, `"guru"`, `"aggressive"`, `"abrasive"`, `"bossy"`, `"emotional"`, `"lacks gravitas"`, `"needs more presence"`, `"executive presence"`, `"natural leader"`, `"cultural fit"`, `"likeable"`.
  2. **Absolute ungrounded generalizations:** `"always"`, `"never"`, `"everyone says"`, `"constantly"`, `"nobody trusts"` without a linked incident ID (`PR-`, `INC-`, `JIRA-`, `#123`) or explicit date in the same sentence. Hyphenated technical compounds such as `"always-on"` are excluded from false positives.
- Computes **Specificity Density**:
  $$\text{SpecificityDensity} = \frac{\text{ClaimsWithVerifiedQuoteAndDate}}{\max(1, \text{TotalClaims})} \cdot 100$$
- Gate rule: Packets with zero claims, any `UNVERIFIED_CLAIM`, `biasFlags.length > 0`, or `SpecificityDensity < 70%` enter **`NEEDS_EVIDENCE_REWRITE`** and block committee lock until remediated.

### 3.3 Cross-Manager Calibration Skew ($z$-Score) and Merit Knapsack
Ratings map to an ordinal scale (`1 = Below`, `2 = Meets`, `3 = Exceeds`, `4 = Redefines`):
- Organization target distribution defaults to `[5%, 65%, 22%, 8%]` ($\mu_{\text{target}} = 2.33, \sigma_{\text{target}} = 0.69$). Target distribution percentages must sum to `100%`.
- For each manager $m$ supervising $n_m \ge 3$ direct reports (managers with $n_m < 3$ are labeled `INSUFFICIENT_SAMPLE`):
  $$z_m = \frac{\bar{r}_m - \mu_{\text{org}}}{\max(\sigma_{\text{org}}, \sigma_{\text{target}}) / \sqrt{n_m}}$$
  Guarding against zero $\sigma_{\text{org}}$ prevents division by zero when all active employees share the same rating. Managers with $z_m > +1.25$ are flagged **`LENIENCY_SKEW`**; managers with $z_m < -1.25$ are flagged **`SEVERITY_SKEW`**, surfacing comparison alerts before committee sign-off.
- **Merit Pool Solver:** Given total payroll base $P$ and approved pool budget $M = p_{\text{pool}} \cdot P$, distributes raises via deterministic tier multipliers `[0.0, 1.0, 1.65, 2.4]` plus guaranteed promotion floor (`minPromoRaisePct`, default `10%`). Employees rated `1 = Below` receive `0.0%` and cannot be promoted. If guaranteed promotion floors alone exceed $M$, the solver flags `OVER_BUDGET` with exact deficit amount rather than silently hiding overspend; otherwise non-promotion multipliers scale proportionally and rounding residuals are reconciled so total spend never exceeds $M$.

### 3.4 Security and Validation Guardrails
- Delivery and feedback uploads are capped at `4 MB` (`CSV/TXT/MD/JSON`), up to `25,000` characters per employee packet and `8,000` characters for manager notes; CSV formula injection (`=`, `+`, `-`, `@`, tab, CR prefix escaping) is sanitized on export.
- Per-IP rate limiting via Supabase (`calibra_rate_limits`: 5 AI synthesis calls per 2 minutes, 25/day per hashed IP, 120/day global cap) with deterministic NLP fallback when rate-limited or when no API key is configured.
- Anti-SSRF protection on Outbox webhook dispatch blocks loopback, private IPv4/IPv6 ranges, cloud metadata hosts, numeric IP literals, embedded URL credentials, and DNS records resolving to private addresses.

## 4. Core Workflows, Human Gates and UI Routes

1. `/` (**Calibration Command Center**):
   - Live KPI cards: Employees Under Review, Bias/Vagueness Flags Open, Skewed Manager Teams, Merit Pool Utilization.
   - Autopilot vs. Human Responsibility Matrix separating automated quote matching, bias linting, and Z-score math from mandatory manager evidence approval and committee rating lock.
   - Audit Trail & Outbox (`#calibration-committee`, HRIS notification preview, SSRF-safe Webhook POST).
2. `/packets` (**Evidence Compiler & Anti-Bias Linter**):
   - Clean intake zone (`Upload Delivery/360 CSV/TXT` or load sample engineering/product cycle data).
   - Interactive split-screen reviewer: competency scorecard on the left with inline **Bias Linter Alerts** (one-click suggested observable rewrite) and clickable **Verified Evidence Quotes** highlighting exact source snippets on the right.
   - Human Gate: Manager signs **"Confirm Evidence & Submit to Calibration"** (disabled while `UNVERIFIED_CLAIM` or unresolved `biasFlags` remain).
3. `/calibration` (**Cross-Team Distribution & Merit Allocator**):
   - Org-wide rating distribution histogram vs. target curve, manager-by-manager Z-score leaderboard highlighting inflation/deflation alerts, and interactive merit % / promotion budget live allocator.
   - Human Gate: Calibration Chair adjusts/locks final ratings and exports **Promotion & Review Packets (A4 Print / `.txt` / `.md`)**.
4. `/frameworks` (**Competency Ladders, Bias Lexicon & Exports**):
   - Edit competency ladders (`L3` to `L6`), configure target distribution curves, bias rules, and minimum promotion raise floors, plus export RFC-4180 payroll-ready merit CSV.

## 5. UX, Visual Design Identity, Accessibility and Persistence

### 5.1 Differentiated Visual Identity & Layout Architecture (Anti-Template Rule)
To stand apart visually across the portfolio (never sharing a generic KPI-plus-table template):
- **Design Genre & Palette:** *Swiss Editorial People-Calibration Desk* on stark studio white (`#FFFFFF` / `#F4F4F5`) with Deep Indigo (`#3730A3`), Crimson Bias-Alert (`#DC2626`), and crisp `1px` structural grid dividers (`#E4E4E7`).
- **Typography Pairing:** `Space Grotesk` display/headers paired with `Inter` body text and `JetBrains Mono` (`tabular-nums`) for Z-scores, percentages, and merit allocations.
- **Distinct Home (`/`) Architecture:** Avoids a generic 4-card KPI grid. Opens into a **Split Calibration Bell-Curve & Cross-Manager Skew Matrix** alongside a live **Anti-Bias Redline Queue** rail on the right.

### 5.2 Accessibility, UI Standards & Persistence
- **Product UI:** Clean English-only SaaS interface (`EN`), `tabular-nums` for percentages, Z-scores, and merit budgets, `white-space: nowrap; flex-shrink: 0` on all buttons/tabs/badges.
- **Responsive & WCAG 2.1 AA:** Verified across `320px` to `1920px` with zero horizontal overflow; Escape/backdrop close on modals; visible focus indicators.
- **Supabase Persistence:** Isolated `calibra_*` tables in Supabase Postgres with RLS + per-session workspace scoping and `localStorage` fallback.

## 6. Directory Structure

```text
calibra/
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Calibration Command Center
│   │   ├── packets/page.tsx                 # Evidence Compiler & Anti-Bias Linter
│   │   ├── calibration/page.tsx             # Cross-Team Skew Z-Score & Merit Allocator
│   │   ├── frameworks/page.tsx              # Competency Ladders, Rules & CSV Export
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           └── synthesize-packet/route.ts
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal
│   │   └── shared/                          # HitlBadge, ActionLoader, DistributionChart, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts
│       ├── domain/                          # evidence-verifier.ts, bias-linter.ts, calibration.ts, merit-solver.ts
│       ├── data/seed.ts                     # Realistic multi-manager engineering & product cycles
│       ├── storage/                         # types.ts, supabase-server.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CALIBRATION_MATH.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/                                   # Vitest bias, quote-verifier, Z-score & merit tests
├── .env.example
├── LICENSE
├── package.json
├── README.md
└── MASTER_PLAN.md
```

## 7. Implementation and Verification Roadmap

1. **Phase 1: Domain Engine, Quote Grounding & Anti-Bias Linter (`src/lib/domain/`, `tests/`)**
   - Implement verbatim quote verification, deterministic bias lexicon scanner, manager Z-score calculation, and budget-constrained merit pool solver with full Vitest coverage.
2. **Phase 2: AI Synthesis API, Security & Persistence (`src/lib/ai/`, `src/lib/storage/`, `src/app/api/`)**
   - Implement `/api/ai/synthesize-packet` with Zod validation and deterministic NLP fallback, CSV injection sanitization, rate limits, and isolated Supabase `calibra_*` tables.
3. **Phase 3: UI Pages, Charts & Printable Packets (`src/app/`, `src/components/`)**
   - Build all 4 routes with live bell-curve/skew visualization, interactive bias rewrites, A4 printable packets, and HRIS CSV export.
4. **Phase 4: Audit, Accessibility, Media & Deployment**
   - Pass `vitest run`, `tsc --noEmit`, `eslint .`, `next build`, Playwright 6-viewport verification, `accesslumens` (`0` Critical/Serious), and live Vercel deploy.
