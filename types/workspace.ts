import type { ProjectBrief, SeverityLevel } from "@/types/brief";

export type ProjectStatus =
  | "Draft"
  | "In Discovery"
  | "Ready for Proposal"
  | "Approved";

export interface ProjectVersion {
  versionId: string;
  createdAt: string;
  label: string;
  originalRequestText: string;
  briefSnapshot: ProjectBrief;
}

export interface ScopeDiffReport {
  id: string;
  revisedRequestText: string;
  analyzedAt: string;
  sourceMode: "ai" | "demo";
  addedRequirements: string[];
  removedRequirements: string[];
  modifiedRequirements: string[];
  potentialScopeExpansion: string[];
  conflictingRequirements: string[];
  approvalQuestions: string[];
}

export interface ProposalDocument {
  generatedAt: string;
  projectOverview: string;
  scopeOfWork: string[];
  deliverables: string[];
  exclusions: string[];
  timelineNote: string;
  budgetNote: string;
  clientResponsibilities: string[];
  approvalSection: string;
}

export interface MeetingActionItem {
  item: string;
  owner: string;
}

export interface MeetingNotesAnalysis {
  id: string;
  notesText: string;
  analyzedAt: string;
  sourceMode: "ai" | "demo";
  decisions: string[];
  actionItems: MeetingActionItem[];
  newRequirements: string[];
  pendingQuestions: string[];
}

export interface EstimationDraft {
  isIndicativeOnly: true;
  complexity: SeverityLevel | "Very High";
  effortRange: string;
  durationRange: string;
  costRange: string;
  dependencies: string[];
  assumptions: string[];
  missingForAccurateEstimate: string[];
}

export interface SavedProject {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  originalRequestText: string;
  brief: ProjectBrief;
  versions: ProjectVersion[];
  scopeDiffs: ScopeDiffReport[];
  proposal: ProposalDocument | null;
  meetingNotes: MeetingNotesAnalysis[];
  estimation: EstimationDraft | null;
}

export type AppSectionView =
  | "dashboard"
  | "new-analysis"
  | "projects"
  | "templates"
  | "settings";

export interface SystemHealthStatus {
  aiConfigured: boolean;
  aiProvider: "openai" | "gemini" | null;
  aiModel: string | null;
  databaseConfigured: boolean;
  databaseProvider: "supabase" | null;
}
