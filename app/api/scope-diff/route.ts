import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SCOPE_DIFF_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError, callStructuredAi, getAiRuntimeConfig } from "@/lib/ai/provider";
import { ScopeDiffAiSchema } from "@/lib/ai/schemas";
import { checkRateLimit } from "@/lib/rate-limit";
import { analyzeScopeDiffWithDemoRules } from "@/lib/workspace-tools";

const ScopeDiffBodySchema = z.object({
  originalRequestText: z.string().min(5),
  revisedRequestText: z.string().min(5).max(15_000),
  mode: z.enum(["auto", "ai", "demo"]).default("auto"),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`diff:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before running another comparison." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ScopeDiffBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide both original and revised client requests (up to 15,000 chars)." },
      { status: 400 }
    );
  }

  const { originalRequestText, revisedRequestText, mode } = parsed.data;
  const aiCfg = getAiRuntimeConfig();
  const shouldUseAi = mode === "ai" || (mode === "auto" && Boolean(aiCfg.provider && aiCfg.apiKey));

  if (shouldUseAi) {
    try {
      const result = await callStructuredAi({
        systemPrompt: SCOPE_DIFF_SYSTEM_PROMPT,
        userPrompt: `ORIGINAL REQUEST:\n${originalRequestText}\n\nREVISED REQUEST:\n${revisedRequestText}`,
        schema: ScopeDiffAiSchema,
      });

      return NextResponse.json({
        diff: {
          id: `diff-ai-${Date.now()}`,
          revisedRequestText,
          analyzedAt: new Date().toISOString(),
          sourceMode: "ai",
          addedRequirements: result.data.added_requirements,
          removedRequirements: result.data.removed_requirements,
          modifiedRequirements: result.data.modified_requirements,
          potentialScopeExpansion: result.data.potential_scope_expansion,
          conflictingRequirements: result.data.conflicting_requirements,
          approvalQuestions: result.data.approval_questions,
        },
      });
    } catch (error) {
      if (error instanceof AiProviderError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
      }
      return NextResponse.json({ error: "AI scope comparison failed." }, { status: 502 });
    }
  }

  const diff = analyzeScopeDiffWithDemoRules(originalRequestText, revisedRequestText);
  return NextResponse.json({ diff });
}
