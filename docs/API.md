# API reference

## `GET /api/health`
Returns service readiness, Supabase configuration status, AI provider availability, and configured server env state (booleans only, no secret values).

## `GET /api/workspace` | `PUT /api/workspace` | `DELETE /api/workspace`
Loads, persists, or resets the scoped `calibra` workspace state (`?workspaceId=<id>` or `x-calibra-workspace-id`). Falls back to client `localStorage` mode when `SUPABASE_URL`, `SUPABASE_API_KEY`, or `CALIBRA_SERVER_DB_SECRET` are omitted.

## `POST /api/ai/synthesize-packet`
Synthesizes structured competency claims from uploaded delivery logs and 360 peer notes, then runs deterministic quote verification and bias linting on every claim.

- Input limits: `rawEvidenceText <= 25,000` chars, `managerDraftNotes <= 8,000` chars.
- Rate limits: `5` AI synthesis calls per `2` minutes and `25` per day per hashed IP, plus `120` per day global cap (`calibra_rate_limits`).
- Fallback: When no API key is configured, the upstream model fails, or a rate limit is reached, the deterministic NLP compiler runs and returns verified claims with `mode: "deterministic"`.

## `POST /api/webhooks/dispatch`
Dispatches an audit payload to an outbound HTTPS/HTTP webhook URL after validating against SSRF (blocks loopback, private IPv4/IPv6 ranges, metadata hosts, numeric IP literals, embedded credentials, and private DNS resolutions).
