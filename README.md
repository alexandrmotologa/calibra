<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="calibra Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">calibra</h1>

<p align="center">
  Evidence-grounded performance review compiler, deterministic anti-bias linter, and cross-manager calibration workspace.
</p>

<p align="center">
  <a href="https://calibra-nine.vercel.app"><strong>Live Production App</strong></a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/CALIBRATION_MATH.md">Calibration Math</a> ·
  <a href="docs/API.md">API Reference</a> ·
  <a href="MASTER_PLAN.md">Master Plan</a> ·
  <a href="LICENSE">MIT License</a>
</p>

---

`calibra` is a Next.js App Router and TypeScript application for internal performance cycles and promotion calibration. It parses uploaded delivery logs and 360 peer notes (`CSV`, `TXT`, `MD`, or `JSON`), anchors every competency claim to a verbatim quote verified in the source text, flags vague or biased phrasing with a deterministic linter, computes cross-manager rating skew Z-scores, and allocates merit pools under committee sign-off.

## Live Demo

<p align="center">
  <img src="docs/images/calibra_demo.gif?raw=true" alt="calibra end-to-end calibration command center, anti-bias redline queue, evidence quote grounding, and merit allocator demo" width="100%" />
</p>

## Interface Walkthrough

| Workflow | View |
| :--- | :--- |
| **Calibration Command Center (`/`)**<br/>Opens directly into the organization rating bell curve against the target distribution, cross-manager Z-score skew matrix (`LENIENCY_SKEW` and `SEVERITY_SKEW`), live anti-bias redline queue with one-click rewrites, and SSRF-safe committee outbox. | <img src="docs/images/desk-desktop.png?raw=true" alt="Calibration Command Center with Bell Curve, Z-Score Matrix, and Anti-Bias Redline Queue" width="560" /> |
| **Evidence Compiler and Anti-Bias Linter (`/packets`)**<br/>Ingests `CSV`, `TXT`, `MD`, or `JSON` logs up to `4 MB`, adds reviewees, verifies verbatim quotes with NFKC normalization, highlights exact spans in source logs, and blocks submission while bias flags or unverified claims remain. | <img src="docs/images/packets-desktop.png?raw=true" alt="Evidence Compiler and Anti-Bias Linter split-screen reviewer" width="560" /> |
| **Cross-Team Calibration and Merit Allocator (`/calibration`)**<br/>Adjusts merit pool budgets and promotion floors in real time, tracks provisional spend on blocked packets, batch-locks verified packets, and previews or prints A4 promotion packets (`.md` / `.txt` / print). | <img src="docs/images/calibration-desktop.png?raw=true" alt="Cross-Team Calibration and Merit Allocator" width="560" /> |
| **Competency Ladders, Lexicon and CSV Export (`/frameworks`)**<br/>Maintains `L3` through `L6` competency expectations, target rating distributions, Z-score thresholds, custom bias lexicon rules, and RFC-4180 payroll CSV exports with `payroll_eligibility` and formula escaping. | <img src="docs/images/frameworks-desktop.png?raw=true" alt="Competency Ladders, Bias Lexicon and CSV Export" width="560" /> |
| **Responsive Mobile Desk (`375px`)**<br/>Verified across `320px` to `1920px` with non-wrapping controls, WCAG 2.1 AA contrast (`100/100` AccessLumens), and zero horizontal overflow. | <img src="docs/images/mobile-desk.png?raw=true" alt="Mobile responsive Calibration Command Center" width="260" /> |

## Ecosystem positioning (0% overlap)

Within the HR and engineering tooling suite, each application owns one bounded lifecycle stage:

| Project | Lifecycle stage | Responsibility |
|---|---|---|
| [hirescore](https://github.com/alexandrmotologa/hirescore) | Pre-hire screening | JD rubric scoring, quote-verified CV review, and interview scheduling |
| [offerbench](https://github.com/alexandrmotologa/offerbench) | Offer negotiation | Compensation bands, pay compression checks, and gross-to-net offer modeling |
| [hr-autopilot](https://github.com/alexandrmotologa/hr-autopilot) | Post-acceptance ops | Onboarding checklists, leave overlap analysis, and offboarding liquidation |
| [payrollguard](https://github.com/alexandrmotologa/payrollguard) | Payroll execution | Monthly payroll variance checks and bank anomaly detection |
| [reviewforge](https://github.com/alexandrmotologa/reviewforge) | Code engineering | Pull-request AST diff auditing and OWASP pre-merge checks |
| `calibra` | Internal review cycle | Evidence-grounded review packets, anti-bias redline linting, Z-score calibration, and merit pool allocation |

## Core capabilities

1. **Calibration command center (`/`)**: Displays the organization rating bell curve against the target distribution, a cross-manager Z-score skew matrix (`LENIENCY_SKEW` above `+1.25` and `SEVERITY_SKEW` below `-1.25`), and a live anti-bias redline queue alongside the committee audit trail and SSRF-safe webhook outbox.
2. **Evidence compiler and anti-bias linter (`/packets`)**: Accepts `CSV`, `TXT`, `MD`, or `JSON` files up to `4 MB` (`25,000` characters per employee packet), adds reviewees, verifies every competency quote via NFKC and diacritic-normalized substring containment, computes Specificity Density, strips lexicon terms cleanly on rewrite, and blocks submission to calibration until resolved.
3. **Cross-team calibration and merit allocator (`/calibration`)**: Supports rating overrides, individual or batch (`Lock All Ready`) committee locks, live bell-curve recalculation, budget-capped merit pool allocation with guaranteed promotion floors (`minPromoRaisePct`), provisional hold accounting for blocked packets, and A4 printable, `.md`, or `.txt` promotion packet export.
4. **Competency ladders, rules, and CSV export (`/frameworks`)**: Configures `L3` through `L6` competency expectations, target rating distributions summing to `100%`, Z-score skew thresholds, custom bias lexicon terms, and RFC-4180 payroll CSV export (`payroll_eligibility` + formula-injection escaping).

## Tech stack

- **Frontend and API**: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, `lucide-react`
- **Validation and testing**: Zod, Vitest
- **AI and deterministic fallback**: Gemini, OpenAI, or Anthropic (server key or BYOK) paired with a deterministic NLP packet compiler when no API key is present or rate limits trigger
- **Persistence**: Isolated `calibra_*` tables in Supabase Postgres with RLS secret-header verification and per-session `localStorage` fallback

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Run tests, typecheck, linter, and production build:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Documentation

- [Architecture overview](docs/ARCHITECTURE.md)
- [Calibration math and merit solver](docs/CALIBRATION_MATH.md)
- [API endpoints and rate limits](docs/API.md)
- [Supabase schema and RLS](docs/supabase_schema.sql)
- [Master plan](MASTER_PLAN.md)
