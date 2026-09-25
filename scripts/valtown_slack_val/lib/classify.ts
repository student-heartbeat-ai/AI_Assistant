// Transcript -> understood intent + category + speaker guess + confidence,
// via the Anthropic API.

import Anthropic from "npm:@anthropic-ai/sdk@0.69.0";

const MODEL_ID = "claude-sonnet-5";

export interface ClassificationResult {
  understood_intent: string;
  category: string;
  user_name: string;
  confidence_score: number;
}

const SYSTEM_PROMPT_TEMPLATE = `You read a raw transcript of a spoken voice message and classify it for a work queue.

Do three things:
1. "understood_intent": rewrite what the speaker wants done, in one clear plain-language sentence (e.g. "Record the sale of 3 HP i3 laptops with 16GB RAM at $1,000 each"). This is your expansion of the raw text, not a verbatim copy of it.
2. "category": pick exactly one category name from this fixed list that best matches the intent: {category_names}
3. "user_name": if the speaker identifies themselves by name in the transcript (e.g. "this is Arshad", "Kiran here"), pick the matching name from this fixed list: {user_names}. If no name is stated or spoken, or the name doesn't match anyone on the list, use "Not Identified". Never guess a name that isn't explicitly said.
4. "confidence_score": a number from 0.0 to 1.0 for how confident you are in the CATEGORY choice specifically (not the user guess) - 1.0 for an unambiguous match, lower for a transcript that could plausibly fit more than one category.

Respond only with the structured fields requested. Category and user_name must be copied exactly as spelled in the lists above.`;

export async function classifyTranscript(
  transcript: string,
  categoryNames: string[],
  userNames: string[],
): Promise<ClassificationResult> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured");
  }

  const client = new Anthropic({ apiKey });

  const response = await client.messages.create({
    model: MODEL_ID,
    max_tokens: 1024,
    thinking: { type: "adaptive" },
    // @ts-ignore - output_config/structured JSON schema output is not yet in this SDK version's types
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            understood_intent: { type: "string" },
            category: { type: "string", enum: categoryNames },
            user_name: { type: "string", enum: userNames },
            confidence_score: {
              type: "number",
              description: "Confidence in the category classification, from 0.0 to 1.0.",
            },
          },
          required: ["understood_intent", "category", "user_name", "confidence_score"],
          additionalProperties: false,
        },
      },
    },
    system: SYSTEM_PROMPT_TEMPLATE
      .replace("{category_names}", categoryNames.join(", "))
      .replace("{user_names}", userNames.join(", ")),
    messages: [{ role: "user", content: `Transcript: "${transcript}"` }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(`model declined: ${JSON.stringify((response as any).stop_details)}`);
  }

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("model returned no text content");
  }

  const result = JSON.parse(textBlock.text) as ClassificationResult;
  // The schema can't enforce a numeric range server-side; clamp defensively
  // so a stray out-of-range value can't violate the DB's CHECK constraint.
  result.confidence_score = Math.max(0, Math.min(1, Number(result.confidence_score)));
  return result;
}
