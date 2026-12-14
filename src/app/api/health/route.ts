import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export async function GET() {
  const supabaseConfigured = isSupabaseConfigured();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  return NextResponse.json({
    ok: true,
    service: "calibra",
    storage: supabaseConfigured ? "supabase" : "localStorage",
    ai: {
      geminiConfigured: hasGemini,
      openAiConfigured: hasOpenAi,
      anthropicConfigured: hasAnthropic,
      deterministicFallbackReady: true,
    },
    webhookConfigured: Boolean(process.env.CALIBRA_OUTBOX_WEBHOOK_URL?.trim()),
    timestamp: new Date().toISOString(),
  });
}
