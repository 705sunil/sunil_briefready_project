import { z } from "zod";

export const PROJECT_CATEGORIES = [
  "Website",
  "Mobile Application",
  "Desktop Software",
  "SaaS Product",
  "AI Application",
  "Automation System",
  "Business Software",
  "College Project",
  "Event Management System",
  "E-Commerce",
  "Portfolio Website",
  "Social Media Campaign",
  "Graphic Design",
  "UI/UX Design",
  "Digital Marketing",
  "Content Creation",
  "Freelance Services",
  "Custom Software Idea",
  "General / Uncategorized",
] as const;

export const SEVERITY_LEVELS = ["High", "Medium", "Low"] as const;

export const AiClassificationSchema = z.object({
  classification: z.enum([
    "valid_project_request",
    "incomplete_valid_project_idea",
    "invalid_random_text",
    "casual_conversation",
    "unrelated_query",
    "unsupported_or_unsafe",
  ]),
  reason: z.string().min(1),
  suggestion: z.string().default(""),
});

export const AiAnalysisResponseSchema = z.object({
  project_title: z.string().min(1),
  project_summary: z.string().min(1),
  project_objective: z.string().min(1),
  target_audience: z.string().min(1),
  project_category: z.enum(PROJECT_CATEGORIES),
  confirmed_requirements: z.array(
    z.object({
      requirement: z.string().min(1),
      source_quote: z.string().nullable().default(null),
    })
  ),
  unclear_requirements: z.array(z.string().min(1)),
  missing_decisions: z.array(z.string().min(1)),
  original_request_evidence: z.array(
    z.object({
      label: z.string().min(1),
      quote: z.string().min(1),
    })
  ),
  deliverables: z.array(z.string().min(1)),
  client_questions: z.array(
    z.object({
      question: z.string().min(1),
      priority: z.enum(SEVERITY_LEVELS),
      reason: z.string().min(1),
    })
  ),
  assumptions: z.array(
    z.object({
      feature: z.string().min(1),
      rationale: z.string().min(1),
    })
  ),
  risks: z.array(
    z.object({
      title: z.string().min(1),
      severity: z.enum(SEVERITY_LEVELS),
      explanation: z.string().min(1),
      source_quote: z.string().nullable().default(null),
    })
  ),
  dependencies: z.array(z.string().min(1)).default([]),
  project_constraints: z.array(z.string().min(1)).default([]),
  indicative_completeness: z.object({
    score: z.number().min(0).max(100),
    status_label: z.enum([
      "Needs clarification",
      "Almost ready",
      "Ready for review",
    ]),
    summary: z.string().min(1),
    why_not_higher: z.array(z.string().min(1)),
    to_improve: z.array(z.string().min(1)),
  }),
  readiness_status: z.array(
    z.object({
      key: z.enum([
        "objective",
        "audience",
        "features",
        "deliverables",
        "timeline",
        "budget",
        "platform",
        "integrations",
      ]),
      label: z.string().min(1),
      completed: z.boolean(),
      evidence_note: z.string().min(1),
    })
  ),
  priority_actions: z
    .array(
      z.object({
        title: z.string().min(1),
        priority: z.enum(SEVERITY_LEVELS),
        why_it_matters: z.string().min(1),
        suggested_next_action: z.string().min(1),
      })
    )
    .max(5),
  recommended_next_steps: z.array(z.string().min(1)),
});

export type AiAnalysisPayload = z.infer<typeof AiAnalysisResponseSchema>;

export const ScopeDiffAiSchema = z.object({
  added_requirements: z.array(z.string()),
  removed_requirements: z.array(z.string()),
  modified_requirements: z.array(z.string()),
  potential_scope_expansion: z.array(z.string()),
  conflicting_requirements: z.array(z.string()),
  approval_questions: z.array(z.string()),
});

export const MeetingNotesAiSchema = z.object({
  decisions: z.array(z.string()),
  action_items: z.array(
    z.object({
      item: z.string().min(1),
      owner: z.string().min(1),
    })
  ),
  new_requirements: z.array(z.string()),
  pending_questions: z.array(z.string()),
});
