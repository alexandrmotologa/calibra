import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getSupabaseConfig, sbFetch } from "../storage/supabase-server";

export const AI_RATE_LIMIT_2M_MAX = 5;
export const AI_RATE_LIMIT_2M_WINDOW_MS = 120_000;
export const AI_RATE_LIMIT_DAILY_MAX = 25;
export const AI_RATE_LIMIT_GLOBAL_DAILY_MAX = 120;

export interface RateLimitInfo {
  allowed: boolean;
  remaining2m: number;
  remainingDay: number;
  resetSeconds: number;
  limitReason?: "2m_burst" | "daily_cap";
}

interface LocalBucket {
  windowHits: number[];
  dayKey: string;
  dayCount: number;
}

const localBuckets = new Map<string, LocalBucket>();

function currentDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function hashClientIp(rawIp: string): string {
  return createHash("sha256")
    .update(rawIp.trim() || "unknown")
    .digest("hex")
    .slice(0, 24);
}

export function getClientIpFromRequest(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function evaluateRateLimitStep(params: {
  windowHits: number[];
  dayKey: string;
  dayCount: number;
  nowMs: number;
  burstMax?: number;
  windowMs?: number;
  dailyMax?: number;
}): {
  info: RateLimitInfo;
  nextWindowHits: number[];
  nextDayKey: string;
  nextDayCount: number;
} {
  const {
    nowMs,
    burstMax = AI_RATE_LIMIT_2M_MAX,
    windowMs = AI_RATE_LIMIT_2M_WINDOW_MS,
    dailyMax = AI_RATE_LIMIT_DAILY_MAX,
  } = params;
  const today = currentDayKey(nowMs);
  const cutoff = nowMs - windowMs;
  const recentHits = params.windowHits.filter((ts) => ts > cutoff && ts <= nowMs);
  const activeDayCount = params.dayKey === today ? params.dayCount : 0;

  if (activeDayCount >= dailyMax) {
    const tomorrowMs = Date.UTC(
      new Date(nowMs).getUTCFullYear(),
      new Date(nowMs).getUTCMonth(),
      new Date(nowMs).getUTCDate() + 1
    );
    return {
      info: {
        allowed: false,
        remaining2m: Math.max(0, burstMax - recentHits.length),
        remainingDay: 0,
        resetSeconds: Math.max(1, Math.ceil((tomorrowMs - nowMs) / 1000)),
        limitReason: "daily_cap",
      },
      nextWindowHits: recentHits,
      nextDayKey: today,
      nextDayCount: activeDayCount,
    };
  }

  if (recentHits.length >= burstMax) {
    const oldest = recentHits[0] ?? nowMs;
    const resetMs = Math.max(1000, oldest + windowMs - nowMs);
    return {
      info: {
        allowed: false,
        remaining2m: 0,
        remainingDay: Math.max(0, dailyMax - activeDayCount),
        resetSeconds: Math.ceil(resetMs / 1000),
        limitReason: "2m_burst",
      },
      nextWindowHits: recentHits,
      nextDayKey: today,
      nextDayCount: activeDayCount,
    };
  }

  const nextWindowHits = [...recentHits, nowMs];
  const nextDayCount = activeDayCount + 1;

  return {
    info: {
      allowed: true,
      remaining2m: Math.max(0, burstMax - nextWindowHits.length),
      remainingDay: Math.max(0, dailyMax - nextDayCount),
      resetSeconds: Math.ceil(windowMs / 1000),
    },
    nextWindowHits,
    nextDayKey: today,
    nextDayCount,
  };
}

function consumeLocalBucket(
  key: string,
  nowMs: number,
  burstMax: number,
  dailyMax: number
): RateLimitInfo {
  const existing = localBuckets.get(key) ?? {
    windowHits: [],
    dayKey: currentDayKey(nowMs),
    dayCount: 0,
  };
  const step = evaluateRateLimitStep({
    windowHits: existing.windowHits,
    dayKey: existing.dayKey,
    dayCount: existing.dayCount,
    nowMs,
    burstMax,
    dailyMax,
  });
  if (step.info.allowed) {
    localBuckets.set(key, {
      windowHits: step.nextWindowHits,
      dayKey: step.nextDayKey,
      dayCount: step.nextDayCount,
    });
  }
  return step.info;
}

interface RateLimitRow {
  key: string;
  window_hits: number[];
  day_key: string;
  day_count: number;
}

async function consumeSupabaseBucket(
  key: string,
  nowMs: number,
  burstMax: number,
  dailyMax: number
): Promise<RateLimitInfo> {
  const encodedKey = encodeURIComponent(key);
  const rows = await sbFetch<RateLimitRow[]>(
    `calibra_rate_limits?key=eq.${encodedKey}&select=*`
  );
  const existing = rows[0] ?? {
    key,
    window_hits: [],
    day_key: currentDayKey(nowMs),
    day_count: 0,
  };

  const step = evaluateRateLimitStep({
    windowHits: existing.window_hits.map(Number),
    dayKey: existing.day_key,
    dayCount: existing.day_count,
    nowMs,
    burstMax,
    dailyMax,
  });

  if (step.info.allowed) {
    await sbFetch("calibra_rate_limits?on_conflict=key", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        key,
        window_hits: step.nextWindowHits,
        day_key: step.nextDayKey,
        day_count: step.nextDayCount,
        updated_at: new Date(nowMs).toISOString(),
      }),
    });
  }

  return step.info;
}

export async function consumeAiRateLimit(
  clientIpHash: string
): Promise<RateLimitInfo> {
  const nowMs = Date.now();
  const ipKey = `ip:${clientIpHash}`;
  const globalKey = "global:daily";

  if (!getSupabaseConfig()) {
    const globalCheck = consumeLocalBucket(
      globalKey,
      nowMs,
      AI_RATE_LIMIT_GLOBAL_DAILY_MAX,
      AI_RATE_LIMIT_GLOBAL_DAILY_MAX
    );
    if (!globalCheck.allowed) return globalCheck;
    return consumeLocalBucket(
      ipKey,
      nowMs,
      AI_RATE_LIMIT_2M_MAX,
      AI_RATE_LIMIT_DAILY_MAX
    );
  }

  try {
    const globalCheck = await consumeSupabaseBucket(
      globalKey,
      nowMs,
      AI_RATE_LIMIT_GLOBAL_DAILY_MAX,
      AI_RATE_LIMIT_GLOBAL_DAILY_MAX
    );
    if (!globalCheck.allowed) return globalCheck;
    return await consumeSupabaseBucket(
      ipKey,
      nowMs,
      AI_RATE_LIMIT_2M_MAX,
      AI_RATE_LIMIT_DAILY_MAX
    );
  } catch {
    return consumeLocalBucket(
      ipKey,
      nowMs,
      AI_RATE_LIMIT_2M_MAX,
      AI_RATE_LIMIT_DAILY_MAX
    );
  }
}
