import { detectContradictions } from "@/lib/request-validator";
import type { ProjectBrief } from "@/types/brief";
import type {
  EstimationDraft,
  MeetingActionItem,
  MeetingNotesAnalysis,
  ProposalDocument,
  ScopeDiffReport,
} from "@/types/workspace";

function splitMeaningfulClauses(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n+|[,;]\s+(?=(?:also|plus|and|with)\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);
}

function tokenizeKeywords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  return shared / Math.max(a.size, b.size);
}

export function analyzeScopeDiffWithDemoRules(
  originalRequestText: string,
  revisedRequestText: string
): ScopeDiffReport {
  const originalClauses = splitMeaningfulClauses(originalRequestText);
  const revisedClauses = splitMeaningfulClauses(revisedRequestText);

  const origTokens = originalClauses.map((c) => ({
    clause: c,
    tokens: tokenizeKeywords(c),
  }));
  const revTokens = revisedClauses.map((c) => ({
    clause: c,
    tokens: tokenizeKeywords(c),
  }));

  const addedRequirements: string[] = [];
  const modifiedRequirements: string[] = [];
  const removedRequirements: string[] = [];

  for (const rev of revTokens) {
    let bestScore = 0;
    let bestMatch = "";
    for (const orig of origTokens) {
      const score = overlapRatio(rev.tokens, orig.tokens);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = orig.clause;
      }
    }

    if (bestScore < 0.25) {
      addedRequirements.push(rev.clause);
    } else if (bestScore < 0.72 && rev.clause !== bestMatch) {
      modifiedRequirements.push(`Changed from "${bestMatch}" -> "${rev.clause}"`);
    }
  }

  for (const orig of origTokens) {
    let bestScore = 0;
    for (const rev of revTokens) {
      const score = overlapRatio(orig.tokens, rev.tokens);
      if (score > bestScore) bestScore = score;
    }
    if (bestScore < 0.25) {
      removedRequirements.push(orig.clause);
    }
  }

  const potentialScopeExpansion: string[] = [];
  const expansionTriggers =
    /(\bmobile app\b|\badmin panel\b|\bpayment\b|\bmulti-?language\b|\bai\b|\bchatbot\b|\banalytics\b|\bcrm\b|\bsubscription\b|\bportal\b)/i;
  for (const added of addedRequirements) {
    if (expansionTriggers.test(added)) {
      potentialScopeExpansion.push(
        `Unapproved expansion risk: "${added}" introduces significant new implementation effort.`
      );
    }
  }
  if (potentialScopeExpansion.length === 0 && addedRequirements.length > 0) {
    potentialScopeExpansion.push(
      `${addedRequirements.length} new requirement(s) detected beyond the original request—confirm whether these are in-scope or a Phase 2 change order.`
    );
  }

  const conflictingRequirements = detectContradictions(
    `${originalRequestText}\n${revisedRequestText}`
  );

  const approvalQuestions: string[] = [];
  if (addedRequirements.length > 0) {
    approvalQuestions.push(
      `Should the ${addedRequirements.length} newly added requirement(s) be included in Phase 1 (with adjusted budget/timeline) or deferred to Phase 2?`
    );
  }
  if (modifiedRequirements.length > 0) {
    approvalQuestions.push(
      "Please confirm that the modified requirements replace the earlier specifications in the original brief."
    );
  }
  if (removedRequirements.length > 0) {
    approvalQuestions.push(
      "Were the omitted items from the original request intentionally dropped from scope?"
    );
  }
  if (approvalQuestions.length === 0) {
    approvalQuestions.push("Confirm no additional changes are pending before scope freeze.");
  }

  return {
    id: `diff-${Date.now()}`,
    revisedRequestText,
    analyzedAt: new Date().toISOString(),
    sourceMode: "demo",
    addedRequirements,
    removedRequirements,
    modifiedRequirements,
    potentialScopeExpansion,
    conflictingRequirements,
    approvalQuestions,
  };
}

export function analyzeMeetingNotesWithDemoRules(
  notesText: string
): MeetingNotesAnalysis {
  const lines = notesText
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((l) => l.length > 4);

  const decisions: string[] = [];
  const actionItems: MeetingActionItem[] = [];
  const newRequirements: string[] = [];
  const pendingQuestions: string[] = [];

  for (const line of lines) {
    // Only extract owner if explicitly formatted like "Owner: John" or "@Priya" or "John to send..."
    const ownerMatch =
      line.match(/\b(?:owner|assigned to|by)\s*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i) ||
      line.match(/@([A-Za-z0-9_]+)/) ||
      line.match(/^([A-Z][a-z]+)\s+(?:will|to)\s+/);
    const owner = ownerMatch ? ownerMatch[1] : "Not specified";

    if (/\?$/.test(line) || /\b(tbd|open question|need to confirm|check with|unclear)\b/i.test(line)) {
      pendingQuestions.push(line);
    } else if (/\b(decided|agreed|approved|confirmed|finalized|will use|chosen)\b/i.test(line)) {
      decisions.push(line);
    } else if (/\b(add|also need|new requirement|include|must support|wants?)\b/i.test(line)) {
      newRequirements.push(line);
    } else if (/\b(action|todo|follow up|send|share|prepare|review|schedule|set up|will|to )\b/i.test(line)) {
      actionItems.push({ item: line, owner });
    } else {
      decisions.push(line);
    }
  }

  return {
    id: `notes-${Date.now()}`,
    notesText,
    analyzedAt: new Date().toISOString(),
    sourceMode: "demo",
    decisions,
    actionItems,
    newRequirements,
    pendingQuestions,
  };
}

export function generateProposalFromBrief(brief: ProjectBrief): ProposalDocument {
  const timelineReadiness = brief.readinessChecklist.find((r) => r.key === "timeline");
  const budgetReadiness = brief.readinessChecklist.find((r) => r.key === "budget");

  const timelineNote = timelineReadiness?.completed
    ? `${timelineReadiness.evidenceNote} (Subject to timely asset delivery and milestone approvals.)`
    : "Not specified — confirm target launch date and review cycles before committing.";

  const budgetNote = budgetReadiness?.completed
    ? `${budgetReadiness.evidenceNote} (Covers only confirmed Phase 1 deliverables listed above.)`
    : "Not specified — confirm approved budget range before finalizing commercial terms.";

  const scopeOfWork = brief.confirmedRequirements
    .map((r) => r.text.trim())
    .filter(Boolean);

  const deliverables = brief.deliverablesChecklist
    .map((d) => d.text.trim())
    .filter(Boolean);

  const exclusions = brief.assumptionsToConfirm
    .map((a) => `${a.feature} (${a.statusLabel})`)
    .filter(Boolean);

  const clientResponsibilities =
    brief.dependencies.length > 0
      ? brief.dependencies.map((d) => d.text.trim()).filter(Boolean)
      : ["Provide timely feedback on drafts, finalized brand assets/copy, and required account access."];

  return {
    generatedAt: new Date().toISOString(),
    projectOverview: `${brief.executiveSummary} Primary objective: ${brief.projectObjective}`,
    scopeOfWork:
      scopeOfWork.length > 0
        ? scopeOfWork
        : ["Scope to be finalized upon client confirmation of open questions."],
    deliverables:
      deliverables.length > 0
        ? deliverables
        : ["Confirmed Phase 1 deliverable list."],
    exclusions:
      exclusions.length > 0
        ? exclusions
        : ["Any features or integrations not explicitly listed in Scope of Work."],
    timelineNote,
    budgetNote,
    clientResponsibilities,
    approvalSection: `Client Approval: Signing or replying "Approved" confirms the Scope of Work, Deliverables, Exclusions, and Responsibilities for ${brief.briefTitle}. Any additions outside this scope will be quoted separately.`,
  };
}

export function buildInitialEstimateFromBrief(brief: ProjectBrief): EstimationDraft {
  const reqCount = brief.confirmedRequirements.length;
  const highRiskCount = brief.scopeRisks.filter((r) => r.severity === "High").length;
  const hasIntegrations = !brief.readinessChecklist.find((r) => r.key === "integrations")?.completed;

  let complexity: EstimationDraft["complexity"] = "Medium";
  let effortRange = "30–55 hours (indicative)";
  let durationRange = "2–4 weeks (indicative)";

  if (
    brief.projectCategory === "SaaS Product" ||
    brief.projectCategory === "Mobile Application" ||
    brief.projectCategory === "AI Application" ||
    reqCount >= 5 ||
    highRiskCount >= 2
  ) {
    complexity = "High";
    effortRange = "70–130 hours (indicative)";
    durationRange = "4–8 weeks (indicative)";
  } else if (
    brief.projectCategory === "Portfolio Website" ||
    brief.projectCategory === "Graphic Design" ||
    reqCount <= 1
  ) {
    complexity = "Low";
    effortRange = "15–30 hours (indicative)";
    durationRange = "1–2 weeks (indicative)";
  }

  const missingForAccurateEstimate = brief.readinessChecklist
    .filter((r) => !r.completed)
    .map((r) => `${r.label}: ${r.evidenceNote}`);

  if (hasIntegrations && missingForAccurateEstimate.length === 0) {
    missingForAccurateEstimate.push("Third-party integration provider specifications.");
  }

  return {
    isIndicativeOnly: true,
    complexity,
    effortRange,
    durationRange,
    costRange: "Not specified — enter your hourly/fixed rate after clarifying missing scope",
    dependencies: brief.dependencies.map((d) => d.text),
    assumptions: brief.assumptionsToConfirm.map(
      (a) => `${a.feature} (${a.statusLabel})`
    ),
    missingForAccurateEstimate,
  };
}
