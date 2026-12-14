import { z } from "zod";

export const AiProviderSchema = z.enum([
  "auto",
  "gemini",
  "openai",
  "anthropic",
  "deterministic",
]);
export type AiProvider = z.infer<typeof AiProviderSchema>;

export interface ResolvedAiConfig {
  provider: Exclude<AiProvider, "auto">;
  apiKey?: string;
  model: string;
}

export function resolveAiConfig(override?: {
  provider?: AiProvider;
  apiKey?: string;
}): ResolvedAiConfig {
  const envProvider = AiProviderSchema.safeParse(
    process.env.CALIBRA_AI_PROVIDER?.trim().toLowerCase() ?? "auto"
  );
  const requested = override?.provider ?? (envProvider.success ? envProvider.data : "auto");
  const byok = override?.apiKey?.trim();

  if (requested === "deterministic") {
    return { provider: "deterministic", model: "deterministic-nlp-v1" };
  }

  const geminiKey =
    (requested === "gemini" && byok) || process.env.GEMINI_API_KEY?.trim() || (requested === "auto" && byok?.startsWith("AIza") ? byok : "");
  const openaiKey =
    (requested === "openai" && byok) || process.env.OPENAI_API_KEY?.trim() || (requested === "auto" && byok?.startsWith("sk-") && !byok?.startsWith("sk-ant-") ? byok : "");
  const anthropicKey =
    (requested === "anthropic" && byok) || process.env.ANTHROPIC_API_KEY?.trim() || (requested === "auto" && byok?.startsWith("sk-ant-") ? byok : "");

  if (requested === "gemini") {
    return geminiKey
      ? { provider: "gemini", apiKey: geminiKey, model: "gemini-2.5-flash" }
      : { provider: "deterministic", model: "deterministic-nlp-v1" };
  }
  if (requested === "openai") {
    return openaiKey
      ? { provider: "openai", apiKey: openaiKey, model: "gpt-4o-mini" }
      : { provider: "deterministic", model: "deterministic-nlp-v1" };
  }
  if (requested === "anthropic") {
    return anthropicKey
      ? { provider: "anthropic", apiKey: anthropicKey, model: "claude-3-5-haiku-latest" }
      : { provider: "deterministic", model: "deterministic-nlp-v1" };
  }

  if (geminiKey) return { provider: "gemini", apiKey: geminiKey, model: "gemini-2.5-flash" };
  if (openaiKey) return { provider: "openai", apiKey: openaiKey, model: "gpt-4o-mini" };
  if (anthropicKey) return { provider: "anthropic", apiKey: anthropicKey, model: "claude-3-5-haiku-latest" };

  return { provider: "deterministic", model: "deterministic-nlp-v1" };
}
