// The shared pipeline: audio -> transcript -> classification -> intents row.

import { getDecryptedTenantConfig } from "../db";
import { logClassificationUsage, logTranscriptionUsage } from "../usage";
import { classifyTranscript } from "./classify";
import { findOrCreateAiUser, insertIntent, loadCategoryUserMaps } from "./db";
import type { TranscribeResult } from "./transcribe";

export async function processAudio(params: {
  tenantId: number;
  source: string;
  // The caller supplies the audio (Slack URL or raw bytes).
  transcribe: (deepgramApiKey: string | null) => Promise<TranscribeResult>;
  // Known speaker (web recorder). Omitted for Slack, where it's inferred.
  speakerName?: string;
}) {
  const { tenantId, source, speakerName } = params;
  // A tenant's own saved keys win; otherwise the env vars are used.
  const keys = await getDecryptedTenantConfig(tenantId);

  const { transcript, languageUsed, durationSeconds } = await params.transcribe(keys.deepgramApiKey);
  await logTranscriptionUsage(tenantId, durationSeconds);
  if (!transcript.trim()) return null;

  // Create the speaker before loading the lists, so the first recording of a
  // new tenant already has an ai_users row.
  const speakerId = speakerName ? await findOrCreateAiUser(tenantId, speakerName) : null;
  const { categoryIds, userIds } = await loadCategoryUserMaps(tenantId);

  const classification = await classifyTranscript(
    transcript,
    Object.keys(categoryIds),
    Object.keys(userIds),
    keys.anthropicApiKey,
  );

  const intentId = await insertIntent({
    tenantId,
    rawText: transcript,
    userId: speakerId ?? userIds[classification.user_name] ?? userIds["Not Identified"],
    understoodIntent: classification.understood_intent,
    categoryId: categoryIds[classification.category],
    confidenceScore: classification.confidence_score,
    source,
  });
  await logClassificationUsage(tenantId, classification.usage, intentId);

  console.log(
    `[Pipeline] intent_id=${intentId} tenant_id=${tenantId} category=${classification.category} language=${languageUsed}`,
  );

  return {
    intentId,
    rawText: transcript,
    understoodIntent: classification.understood_intent,
    category: classification.category,
    userName: speakerName ?? classification.user_name,
    confidenceScore: classification.confidence_score,
  };
}
