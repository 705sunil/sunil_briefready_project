import assert from "node:assert/strict";
import test from "node:test";
import { mapAiPayloadToProjectBrief } from "@/lib/ai/mapper";
import { AiProviderError, callStructuredAi } from "@/lib/ai/provider";
import { AiAnalysisResponseSchema } from "@/lib/ai/schemas";
import { verifyExactQuote } from "@/lib/ai/verify-evidence";
import { analyzeRequestWithDemoRules } from "@/lib/demo-brief-generator";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import { generateBriefPdfBytes } from "@/lib/export-pdf";
import { formatBriefForCopy } from "@/lib/format-brief";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateProjectRequest } from "@/lib/request-validator";
import { SAMPLE_REQUESTS } from "@/lib/sample-requests";
import {
  analyzeMeetingNotesWithDemoRules,
  analyzeScopeDiffWithDemoRules,
  generateProposalFromBrief,
} from "@/lib/workspace-tools";

// ==========================================
// PHASE 3: INPUT VALIDATION TESTS (1-9)
// ==========================================

test("1. Detailed valid request passes validation and extracts verified quotes", () => {
  const sample = SAMPLE_REQUESTS[0];
  const val = validateProjectRequest(sample.text);
  assert.equal(val.isProcessable, true);
  assert.equal(val.classification, "valid_project_request");

  const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
  assert.equal(brief.projectCategory, "E-Commerce");
  assert.ok(brief.confirmedRequirements.length >= 1);
  for (const req of brief.confirmedRequirements) {
    if (req.evidenceStatus === "verified" && req.sourceQuote) {
      assert.ok(sample.text.includes(req.sourceQuote));
    }
  }
});

test("2. Short valid requests are accepted and categorized properly", () => {
  const cases = [
    { text: "Build an e-commerce website for a clothing brand.", cat: "E-Commerce" },
    { text: "I need a portfolio website for a photographer.", cat: "Portfolio Website" },
    { text: "Create an app for college students.", cat: "College Project" },
    { text: "Develop a customer management system.", cat: "Business Software" },
  ] as const;

  for (const c of cases) {
    const val = validateProjectRequest(c.text);
    assert.equal(val.isProcessable, true, `Should accept: ${c.text}`);
    const brief = analyzeRequestWithDemoRules(c.text, "incomplete_valid_project_idea");
    assert.equal(brief.projectCategory, c.cat);
  }
});

test("3. Incomplete valid project ideas pass with gap analysis instead of rejection", () => {
  const ideas = [
    "I want to start an online business.",
    "Need a website for my company.",
    "I want an app like Instagram but for college students.",
  ];
  for (const idea of ideas) {
    const val = validateProjectRequest(idea);
    assert.equal(val.isProcessable, true, `Should accept incomplete idea: ${idea}`);
    assert.equal(val.classification, "incomplete_valid_project_idea");
    const brief = analyzeRequestWithDemoRules(idea, "incomplete_valid_project_idea");
    assert.ok(brief.missingDecisions.length > 0);
    assert.ok(brief.questionsForClient.length > 0);
  }
});

test("4. Random keyboard text, digits, and symbols are rejected cleanly", () => {
  const invalids = [
    "asdfghjkl qwerty 123456",
    "zzz xxx abc random",
    "12345 67890",
    "!!! ??? ###",
    "   ",
  ];
  for (const text of invalids) {
    const val = validateProjectRequest(text);
    assert.equal(val.isProcessable, false, `Should reject: ${text}`);
    assert.equal(val.classification, "invalid_random_text");
  }
});

test("5. Casual greetings are classified as casual_conversation and rejected", () => {
  for (const greeting of ["Hello", "How are you?", "Good morning"]) {
    const val = validateProjectRequest(greeting);
    assert.equal(val.isProcessable, false);
    assert.equal(val.classification, "casual_conversation");
  }
});

test("6. Unrelated trivia/general questions are rejected as unrelated_query", () => {
  for (const q of [
    "Who won yesterday's cricket match?",
    "Explain photosynthesis.",
    "What is the capital of France?",
  ]) {
    const val = validateProjectRequest(q);
    assert.equal(val.isProcessable, false);
    assert.equal(val.classification, "unrelated_query");
  }
});

test("7. Contradictory requirements are detected and surfaced as High severity risks", () => {
  const text =
    "Build a mobile application for field staff. The application must work without internet. All features must require continuous cloud connectivity.";
  const val = validateProjectRequest(text);
  assert.equal(val.isProcessable, true);
  assert.ok(val.contradictions.length >= 1);

  const brief = analyzeRequestWithDemoRules(text, "valid_project_request");
  assert.ok(brief.contradictionsDetected.length >= 1);
  assert.ok(
    brief.scopeRisks.some((r) => r.severity === "High" && /conflict/i.test(r.title))
  );
});

test("8. Extremely long requests (>15,000 chars) are safely caught", () => {
  const huge = "Build a website for our company. ".repeat(600);
  const val = validateProjectRequest(huge);
  assert.equal(val.isProcessable, false);
  assert.equal(val.classification, "extremely_long_input");
});

test("9. Mixed Hindi-English (Hinglish) project request is accepted and analyzed", () => {
  const hinglish =
    "Mujhe ek coaching institute ke liye website banwani hai jisme student login aur fees payment ho.";
  const val = validateProjectRequest(hinglish);
  assert.equal(val.isProcessable, true);
  const brief = analyzeRequestWithDemoRules(hinglish, "incomplete_valid_project_idea");
  assert.ok(brief.confirmedRequirements.length >= 1);
});

// ==========================================
// PHASE 4: MULTI-CATEGORY ANALYSIS (10-15)
// ==========================================

test("10-14. All 5 core sample categories produce tailored non-generic briefs", () => {
  const expectedCategories = [
    "E-Commerce",
    "Mobile Application",
    "Event Management System",
    "Social Media Campaign",
    "Website",
  ] as const;

  SAMPLE_REQUESTS.forEach((sample, idx) => {
    const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
    assert.equal(brief.projectCategory, expectedCategories[idx]);
    assert.equal(brief.readinessChecklist.length, 8);
    assert.ok(brief.priorityActions.length >= 1);
    assert.ok(brief.originalRequestEvidence.every((e) => sample.text.includes(e.quote)));
  });

  // Portfolio website should not force e-commerce checkout items
  const portfolio = analyzeRequestWithDemoRules(
    "I need a portfolio website for a photographer with bio, galleries, and contact form.",
    "incomplete_valid_project_idea"
  );
  assert.equal(portfolio.projectCategory, "Portfolio Website");
  assert.ok(
    !portfolio.deliverablesChecklist.some((d) => /checkout|payment gateway/i.test(d.text))
  );
});

test("15. Scope Change Detector compares original and revised requests without assuming approval", () => {
  const original = "Build a portfolio website with gallery and contact form.";
  const revised =
    "Build a portfolio website with gallery, contact form, and also add an admin panel with paid client subscriptions and mobile app.";
  const diff = analyzeScopeDiffWithDemoRules(original, revised);
  assert.ok(diff.addedRequirements.length >= 1);
  assert.ok(diff.potentialScopeExpansion.length >= 1);
  assert.ok(diff.approvalQuestions.length >= 1);
});

// ==========================================
// PHASE 2: AI PROVIDER ERROR HANDLING & VERIFICATION
// ==========================================

test("AI provider rejects missing API key with MISSING_API_KEY", async () => {
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "sys",
        userPrompt: "user",
        schema: AiAnalysisResponseSchema,
        env: {},
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "MISSING_API_KEY"
  );
});

test("AI provider handles HTTP 500 failure, 429 rate limit, empty response, invalid JSON, and Zod mismatch", async () => {
  const baseEnv = { AI_PROVIDER: "openai", OPENAI_API_KEY: "test-key" };

  // HTTP 500
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () => new Response("Internal error", { status: 500 }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "UPSTREAM_ERROR"
  );

  // HTTP 429 Rate limit
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () => new Response("Too many requests", { status: 429 }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "RATE_LIMIT"
  );

  // Empty response
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), {
            status: 200,
          }),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "EMPTY_RESPONSE"
  );

  // Invalid JSON
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({ choices: [{ message: { content: "{not-valid-json" } }] }),
            { status: 200 }
          ),
      }),
    (err: unknown) => err instanceof AiProviderError && err.code === "INVALID_JSON"
  );

  // Schema validation mismatch
  await assert.rejects(
    () =>
      callStructuredAi({
        systemPrompt: "s",
        userPrompt: "u",
        schema: AiAnalysisResponseSchema,
        env: baseEnv,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ unexpected: true }) } }],
            }),
            { status: 200 }
          ),
      }),
    (err: unknown) =>
      err instanceof AiProviderError && err.code === "SCHEMA_VALIDATION_FAILED"
  );
});

test("Verbatim quote verifier never allows fabricated quotes", () => {
  const original = "We need a clean portfolio website for a photographer.";
  assert.equal(
    verifyExactQuote(original, "portfolio website for a photographer"),
    "portfolio website for a photographer"
  );
  assert.equal(verifyExactQuote(original, "Needs Stripe checkout and 10 pages"), null);

  const mapped = mapAiPayloadToProjectBrief({
    payload: {
      project_title: "Photographer Portfolio",
      project_summary: "Portfolio site",
      project_objective: "Showcase work",
      target_audience: "Prospective clients",
      project_category: "Portfolio Website",
      confirmed_requirements: [
        { requirement: "Build gallery", source_quote: "fabricated non-existent quote" },
      ],
      unclear_requirements: ["Number of galleries"],
      missing_decisions: ["Hosting"],
      original_request_evidence: [{ label: "Goal", quote: "clean portfolio website" }],
      deliverables: ["Responsive site"],
      client_questions: [
        { question: "How many photos?", priority: "High", reason: "Layout sizing" },
      ],
      assumptions: [{ feature: "CMS", rationale: "Not specified" }],
      risks: [],
      dependencies: [],
      project_constraints: [],
      indicative_completeness: {
        score: 50,
        status_label: "Almost ready",
        summary: "Partial",
        why_not_higher: ["Missing hosting"],
        to_improve: ["Confirm hosting"],
      },
      readiness_status: [
        {
          key: "objective",
          label: "Project objective",
          completed: true,
          evidence_note: "Clear",
        },
      ],
      priority_actions: [],
      recommended_next_steps: ["Ask client"],
    },
    originalRequestText: original,
    validationClassification: "incomplete_valid_project_idea",
    contradictions: [],
    provider: "openai",
    model: "gpt-4o-mini",
  });

  assert.equal(mapped.confirmedRequirements[0].evidenceStatus, "unverified");
  assert.equal(mapped.confirmedRequirements[0].sourceQuote, null);
  assert.equal(mapped.originalRequestEvidence[0].verified, true);
});

test("Rate limiter blocks repeated burst requests past limit", () => {
  const key = `test-ip-${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    assert.equal(checkRateLimit(key, 3, 10_000).allowed, true);
  }
  const blocked = checkRateLimit(key, 3, 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

// ==========================================
// PHASE 5-7: PDF, SPECIAL CHARS, EDITING, NOTES, PROPOSAL
// ==========================================

test("Meeting notes analyzer never invents action item owners", () => {
  const notes = `
- Decided to launch Phase 1 with Razorpay.
- Send updated wireframes by Friday.
- Priya will share final brand deck tomorrow.
- Should we support GST invoicing?
  `;
  const parsed = analyzeMeetingNotesWithDemoRules(notes);
  assert.ok(parsed.decisions.length >= 1);
  assert.ok(parsed.pendingQuestions.length >= 1);
  const unnamed = parsed.actionItems.find((a) => a.item.includes("wireframes"));
  assert.ok(unnamed);
  assert.equal(unnamed.owner, "Not specified");
  const named = parsed.actionItems.find((a) => a.item.includes("Priya"));
  assert.ok(named);
  assert.equal(named.owner, "Priya");
});

test("Proposal generator respects unconfirmed budget/timeline", () => {
  const brief = analyzeRequestWithDemoRules(
    "Need a website for my company.",
    "incomplete_valid_project_idea"
  );
  const proposal = generateProposalFromBrief(brief);
  assert.ok(proposal.timelineNote.startsWith("Not specified"));
  assert.ok(proposal.budgetNote.startsWith("Not specified"));
});

test("PDF export handles long content, Indian Rupee symbol (₹), and latest edits", async () => {
  const longRequest = `${SAMPLE_REQUESTS[0].text}\nBudget expectation is around ₹75,000 – ₹1,20,000 for Phase 1.`;
  const brief = analyzeRequestWithDemoRules(longRequest, "valid_project_request");
  brief.briefTitle = "Edited ₹1,20,000 Storefront Brief — Phase 1";
  brief.confirmedRequirements[0].text =
    "EDITED_REQ: Support ₹ INR pricing and multi-step checkout " +
    "with detailed SKU inventory rules ".repeat(12);
  brief.deliverablesChecklist[0].completed = true;
  brief.questionsForClient[0].status = "Sent";
  brief.questionsForClient[0].answerNotes = "Client prefers Razorpay";

  const copied = formatBriefForCopy(brief);
  assert.ok(copied.includes("Edited ₹1,20,000 Storefront Brief"));
  assert.ok(copied.includes("EDITED_REQ:"));
  assert.ok(copied.includes("- [x]"));
  assert.ok(copied.includes("| Sent]"));
  assert.ok(copied.includes("Client prefers Razorpay"));

  const pdfBytes = await generateBriefPdfBytes(brief);
  assert.ok(pdfBytes.length > 5000);
  const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
  assert.ok(header.startsWith("%PDF-1."));
});

test("Evidence extractor excludes greetings, closings, and filler text", () => {
  for (const sample of SAMPLE_REQUESTS) {
    const brief = analyzeRequestWithDemoRules(sample.text, "valid_project_request");
    for (const evi of brief.originalRequestEvidence) {
      assert.equal(
        /^(hey\s+team|hi\s+there|hello|hi!|let\s+us\s+know|thanks|best\s+regards)/i.test(
          evi.quote.trim()
        ),
        false,
        `Should never include greeting/closing as evidence: "${evi.quote}"`
      );
      assert.equal(isMeaningfulEvidenceQuote(sample.text, evi.quote), true);
    }
  }

  // Editing quote to non-matching string fails verbatim verification
  assert.equal(
    isMeaningfulEvidenceQuote(
      "Build an e-commerce store with product catalog.",
      "Hey team,"
    ),
    false
  );
  assert.equal(
    isMeaningfulEvidenceQuote(
      "Build an e-commerce store with product catalog.",
      "Build a custom blockchain platform."
    ),
    false
  );
});
