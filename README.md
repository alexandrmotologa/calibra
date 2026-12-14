<h1 align="center">calibra</h1>

<p align="center">
  Evidence-grounded performance review compiler, deterministic anti-bias linter, and cross-manager calibration workspace.
</p>

<p align="center">
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/CALIBRATION_MATH.md">Calibration Math</a> ·
  <a href="docs/API.md">API Reference</a> ·
  <a href="MASTER_PLAN.md">Master Plan</a> ·
  <a href="LICENSE">MIT License</a>
</p>

---

`calibra` is a Next.js App Router and TypeScript application for internal performance cycles and promotion calibration. It parses uploaded delivery logs and 360 peer notes (`CSV`, `TXT`, `MD`, or `JSON`), anchors every competency claim to a verbatim quote verified in the source text, flags vague or biased phrasing with a deterministic linter, computes cross-manager rating skew Z-scores, and allocates merit pools under committee sign-off.

## Ecosystem positioning (0% overlap)

Within the HR and engineering tooling suite in `B:\workgit`, each application owns one bounded lifecycle stage:

| Project | Lifecycle stage | Responsibility |
|---|---|---|
| `hirescore` | Pre-hire screening | JD rubric scoring, quote-verified CV review, and interview scheduling |
| `offerbench` | Offer negotiation | Compensation bands, pay compression checks, and gross-to-net offer modeling |
| `hr-autopilot` | Post-acceptance ops | Onboarding checklists, leave overlap analysis, and offboarding liquidation |
| `payrollguard` | Payroll execution | Monthly payroll variance checks and bank anomaly detection |
| `reviewforge` | Code engineering | Pull-request AST diff auditing and OWASP pre-merge checks |
| `calibra` | Internal review cycle | Evidence-grounded review packets, anti-bias redline linting, Z-score calibration, and merit pool allocation |

## Core capabilities

1. **Calibration command center (`/`)**: Displays the organization rating bell curve against the target distribution, a cross-manager Z-score skew matrix (`LENIENCY_SKEW` above `+1.25` and `SEVERITY_SKEW` below `-1.25`), and a live anti-bias redline queue alongside the committee audit trail and SSRF-safe webhook outbox.
2. **Evidence compiler and anti-bias linter (`/packets`)**: Accepts `CSV`, `TXT`, `MD`, or `JSON` files up to `4 MB` (`25,000` characters per employee packet), verifies every competency quote via NFKC and diacritic-normalized substring containment, computes Specificity Density, flags unmeasurable personality traits or unanchored generalizations, and blocks submission to calibration until resolved.
3. **Cross-team calibration and merit allocator (`/calibration`)**: Supports rating overrides, committee rating lock, live bell-curve recalculation, budget-capped merit pool allocation with guaranteed promotion floors (`minPromoRaisePct`), and A4 printable, `.md`, or `.txt` promotion packet export.
4. **Competency ladders, rules, and CSV export (`/frameworks`)**: Configures `L3` through `L6` competency expectations, target rating distributions, Z-score skew thresholds, custom bias lexicon terms, and RFC-4180 payroll CSV export with formula-injection escaping.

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
