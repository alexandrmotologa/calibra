import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAndVerifyPublicWebhookUrl } from "@/lib/utils/security";

const WebhookDispatchSchema = z.object({
  webhookUrl: z.string().min(1).max(500).optional(),
  eventType: z.string().min(1).max(80),
  subject: z.string().min(1).max(200),
  payload: z.record(z.unknown()),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = WebhookDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid webhook dispatch request.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const targetRaw =
    parsed.data.webhookUrl?.trim() ||
    process.env.CALIBRA_OUTBOX_WEBHOOK_URL?.trim();

  if (!targetRaw) {
    return NextResponse.json({
      delivered: false,
      status: "queued",
      reason: "No external webhook URL configured; recorded in local audit outbox.",
    });
  }

  const verified = await resolveAndVerifyPublicWebhookUrl(targetRaw);
  if (!verified.ok) {
    return NextResponse.json(
      {
        delivered: false,
        status: "blocked",
        error: verified.reason,
      },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(verified.url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "calibra-outbox/1.0",
      },
      body: JSON.stringify({
        source: "calibra",
        eventType: parsed.data.eventType,
        subject: parsed.data.subject,
        timestamp: new Date().toISOString(),
        payload: parsed.data.payload,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    return NextResponse.json({
      delivered: res.ok,
      status: res.ok ? "delivered" : "failed",
      httpStatus: res.status,
    });
  } catch (err) {
    return NextResponse.json(
      {
        delivered: false,
        status: "failed",
        error: err instanceof Error ? err.message : "Outbound webhook request failed.",
      },
      { status: 502 }
    );
  }
}
