// Cost rates and logging for usage_events (see scripts/add_usage_events.sql).
// Cost is captured at call time, so past rows keep the rate that applied then.
// Rates as of 2026-09: Deepgram nova-3 pre-recorded multilingual $0.0052/min;
// claude-sonnet-5 $2 / $10 per 1M input / output tokens.

import { getPool } from "./db";

export const DEEPGRAM_COST_PER_SECOND = 0.0052 / 60;
export const ANTHROPIC_INPUT_COST_PER_TOKEN = 2.0 / 1_000_000;
export const ANTHROPIC_OUTPUT_COST_PER_TOKEN = 10.0 / 1_000_000;

interface UsageEvent {
  tenantId: number;
  provider: "deepgram" | "anthropic";
  reasonKey: string;
  reasonDisplayName: string;
  audioSeconds?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd: number;
  intentId?: string;
}

// Never throws: losing a cost row is better than losing the transcription.
async function insertUsage(e: UsageEvent) {
  try {
    await getPool().query(
      `INSERT INTO usage_events (tenant_id, provider, reason_key, reason_display_name,
         audio_seconds, input_tokens, output_tokens, cost_usd, intent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        e.tenantId,
        e.provider,
        e.reasonKey,
        e.reasonDisplayName,
        e.audioSeconds ?? null,
        e.inputTokens ?? null,
        e.outputTokens ?? null,
        e.costUsd,
        e.intentId ?? null,
      ],
    );
  } catch (err) {
    console.error("[Usage] Failed to log usage event:", err);
  }
}

export function logTranscriptionUsage(tenantId: number, audioSeconds: number) {
  return insertUsage({
    tenantId,
    provider: "deepgram",
    reasonKey: "audio_transcribe",
    reasonDisplayName: "Audio Transcription",
    audioSeconds,
    costUsd: audioSeconds * DEEPGRAM_COST_PER_SECOND,
  });
}

export function logClassificationUsage(
  tenantId: number,
  usage: { inputTokens: number; outputTokens: number },
  intentId: string,
) {
  return insertUsage({
    tenantId,
    provider: "anthropic",
    reasonKey: "intent_analysis",
    reasonDisplayName: "Intent Analysis",
    ...usage,
    costUsd:
      usage.inputTokens * ANTHROPIC_INPUT_COST_PER_TOKEN + usage.outputTokens * ANTHROPIC_OUTPUT_COST_PER_TOKEN,
    intentId,
  });
}
