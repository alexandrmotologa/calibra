import { describe, expect, it } from "vitest";
import { validatePublicWebhookUrl } from "../src/lib/utils/security";
import { evaluateRateLimitStep } from "../src/lib/ai/rate-limit";
import { synthesizePacketDeterministically } from "../src/lib/ai/fallback";

describe("anti-SSRF webhook URL validator", () => {
  it("blocks localhost, private IPv4/IPv6, metadata, numeric IPs, and embedded credentials", () => {
    expect(validatePublicWebhookUrl("http://localhost:3000/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://127.0.0.1/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://10.0.0.15/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://192.168.1.50/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://[::1]/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://2130706433/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://user:pass@hooks.example.com/in").ok).toBe(false);
    expect(validatePublicWebhookUrl("ftp://hooks.example.com/in").ok).toBe(false);
  });

  it("allows valid public HTTPS webhook URLs", () => {
    const res = validatePublicWebhookUrl("https://hooks.slack.com/services/T000/B000/XXXX");
    expect(res.ok).toBe(true);
  });
});

describe("AI rate limiter and deterministic fallback", () => {
  it("enforces 2-minute burst and daily cap cleanly", () => {
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);
    const hits = [now - 10_000, now - 20_000, now - 30_000, now - 40_000, now - 50_000];
    const burst = evaluateRateLimitStep({
      windowHits: hits,
      dayKey: "2026-12-14",
      dayCount: 5,
      nowMs: now,
    });
    expect(burst.info.allowed).toBe(false);
    expect(burst.info.limitReason).toBe("2m_burst");

    const daily = evaluateRateLimitStep({
      windowHits: [],
      dayKey: "2026-12-14",
      dayCount: 25,
      nowMs: now,
    });
    expect(daily.info.allowed).toBe(false);
    expect(daily.info.limitReason).toBe("daily_cap");
  });

  it("compiles verbatim verified claims deterministically without an API key", () => {
    const log = [
      "[2026-09-12] [PR-4410] Migrated 14 billing workers with zero downtime and cut p99 latency to 135ms.",
      "[2026-10-04] [PEER-360] Paired weekly with L4 engineers on distributed tracing telemetry.",
    ].join("\n");

    const result = synthesizePacketDeterministically({
      employeeName: "Claire Moreau",
      rawEvidenceText: log,
    });

    expect(result.claims.length).toBe(2);
    expect(result.claims.every((c) => c.verified)).toBe(true);
    expect(result.claims.every((c) => c.dateAnchored)).toBe(true);
  });
});
