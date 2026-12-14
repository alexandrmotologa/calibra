# Architecture

`calibra` separates deterministic verification and calibration math from optional LLM synthesis so every promotion claim and raise calculation remains reproducible without external AI availability.

## System flow

1. **Intake (`src/lib/domain/intake-parser.ts`)**: Parses uploaded `CSV`, `TXT`, `MD`, or `JSON` delivery logs and 360 peer notes up to `4 MB` and truncates packet text beyond `25,000` characters.
2. **Evidence compiler (`src/app/api/ai/synthesize-packet/route.ts`)**: Uses the configured LLM (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or user-supplied BYOK key) when available and within rate limits, and falls back to `src/lib/ai/fallback.ts` otherwise.
3. **Verification and anti-bias gates (`src/lib/domain/evidence-verifier.ts`, `src/lib/domain/bias-linter.ts`)**: Every synthesized or edited claim runs through NFKC + whitespace-normalized substring verification against the raw source text and deterministic lexicon scanning. Rewrites strip all lexicon matches from the target sentence so zero bias residue remains. Packets with unverified claims, unresolved bias flags, or Specificity Density below `70%` stay in `NEEDS_EVIDENCE_REWRITE`.
4. **Calibration and merit solver (`src/lib/domain/calibration.ts`, `src/lib/domain/merit-solver.ts`)**: Computes per-manager Z-scores against the organization distribution, tracks committee locks, solves budget-capped merit percentages with promotion floors, and labels each payroll export row as `ELIGIBLE_LOCKED`, `HOLD_PENDING_LOCK`, or `HOLD_BLOCKED_PACKET`.
5. **Persistence and outbox (`src/lib/storage/supabase-server.ts`, `src/app/api/webhooks/dispatch/route.ts`)**: Validates workspace payloads with strict Zod size bounds, persists workspace state in isolated `calibra_*` Supabase tables guarded by `calibra_internal.verify_server_secret()`, and validates outbound webhook URLs against SSRF before dispatch.
