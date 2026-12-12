"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BriefResultsSection } from "@/components/BriefResultsSection";
import { DashboardHomeView } from "@/components/DashboardHomeView";
import { Header } from "@/components/Header";
import { HeroSection } from "@/components/HeroSection";
import { MyProjectsView } from "@/components/MyProjectsView";
import { RequestInputPanel } from "@/components/RequestInputPanel";
import { SettingsView } from "@/components/SettingsView";
import { TemplatesView } from "@/components/TemplatesView";
import {
  AiServiceError,
  BriefValidationError,
  generateProjectBrief,
} from "@/lib/brief-generator";
import { computeCompletenessAssessment } from "@/lib/completeness";
import { buildClientMessageDraft } from "@/lib/demo-brief-generator";
import { isMeaningfulEvidenceQuote } from "@/lib/evidence-filter";
import { SAMPLE_REQUESTS, type SampleCategoryId } from "@/lib/sample-requests";
import {
  clearLocalProjects,
  deleteProjectFromServer,
  fetchProjectsFromServer,
  loadLocalProjects,
  saveLocalProjects,
  saveProjectToServer,
} from "@/lib/storage/projects-store";
import type {
  ProjectBrief,
  ReadinessKey,
} from "@/types/brief";
import type {
  AppSectionView,
  EstimationDraft,
  MeetingNotesAnalysis,
  ProjectStatus,
  ProposalDocument,
  SavedProject,
  ScopeDiffReport,
  SystemHealthStatus,
} from "@/types/workspace";

function cloneBrief(brief: ProjectBrief): ProjectBrief {
  return {
    ...brief,
    contradictionsDetected: brief.contradictionsDetected.map((c) => ({ ...c })),
    completeness: {
      ...brief.completeness,
      whyNotHigher: [...brief.completeness.whyNotHigher],
      toImprove: [...brief.completeness.toImprove],
    },
    priorityActions: brief.priorityActions.map((a) => ({ ...a })),
    readinessChecklist: brief.readinessChecklist.map((r) => ({ ...r })),
    confirmedRequirements: brief.confirmedRequirements.map((item) => ({ ...item })),
    unclearInformation: brief.unclearInformation.map((item) => ({ ...item })),
    missingDecisions: brief.missingDecisions.map((item) => ({ ...item })),
    scopeRisks: brief.scopeRisks.map((item) => ({ ...item })),
    assumptionsToConfirm: brief.assumptionsToConfirm.map((item) => ({ ...item })),
    deliverablesChecklist: brief.deliverablesChecklist.map((item) => ({ ...item })),
    questionsForClient: brief.questionsForClient.map((item) => ({ ...item })),
    dependencies: brief.dependencies.map((d) => ({ ...d })),
    projectConstraints: brief.projectConstraints.map((c) => ({ ...c })),
    recommendedNextSteps: brief.recommendedNextSteps.map((s) => ({ ...s })),
    originalRequestEvidence: brief.originalRequestEvidence.map((item) => ({ ...item })),
  };
}

const DEFAULT_HEALTH: SystemHealthStatus = {
  aiConfigured: false,
  aiProvider: null,
  aiModel: null,
  databaseConfigured: false,
  databaseProvider: null,
};

export function BriefReadyApp() {
  const [activeView, setActiveView] = useState<AppSectionView>("new-analysis");
  const [health, setHealth] = useState<SystemHealthStatus>(DEFAULT_HEALTH);

  // Saved projects state
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // Active brief editor state
  const [requestText, setRequestText] = useState("");
  const [selectedSampleId, setSelectedSampleId] =
    useState<SampleCategoryId | null>(null);
  const [loadedSampleNotice, setLoadedSampleNotice] = useState<string | null>(null);
  const [generatedBrief, setGeneratedBrief] = useState<ProjectBrief | null>(null);
  const [editableBrief, setEditableBrief] = useState<ProjectBrief | null>(null);
  const [editingSavedProjectId, setEditingSavedProjectId] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] =
    useState<BriefValidationError | null>(null);
  const [generationError, setGenerationError] =
    useState<AiServiceError | null>(null);
  const [hasEdits, setHasEdits] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const loadHealthAndProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = (await res.json()) as SystemHealthStatus;
      setHealth(data);

      if (data.databaseConfigured) {
        try {
          const remoteProjects = await fetchProjectsFromServer();
          setProjects(remoteProjects);
          if (remoteProjects[0]) {
            setActiveProjectId((id) => id ?? remoteProjects[0].id);
          }
          return;
        } catch {
          // Fallback to local if remote table isn't ready yet
        }
      }
    } catch {
      // Keep default health
    }

    const local = loadLocalProjects();
    setProjects(local);
    if (local[0]) setActiveProjectId((id) => id ?? local[0].id);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!active) return;
      await loadHealthAndProjects();
    }
    void init();
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, [loadHealthAndProjects]);

  const persistProject = useCallback(
    (updatedProject: SavedProject) => {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === updatedProject.id);
        const next = exists
          ? prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
          : [updatedProject, ...prev];
        saveLocalProjects(next);
        return next;
      });
      if (health.databaseConfigured) {
        void saveProjectToServer(updatedProject).catch(() => {});
      }
    },
    [health.databaseConfigured]
  );

  function updateActiveBrief(updater: (prev: ProjectBrief) => ProjectBrief) {
    if (!editableBrief) return;
    const nextBrief = updater(editableBrief);
    setEditableBrief(nextBrief);
    setHasEdits(true);
    if (editingSavedProjectId) {
      const existing = projects.find((p) => p.id === editingSavedProjectId);
      if (existing) {
        persistProject({
          ...existing,
          updatedAt: new Date().toISOString(),
          brief: cloneBrief(nextBrief),
        });
      }
    }
  }

  function handleChangeRequestText(value: string) {
    setRequestText(value);
    if (selectedSampleId) {
      const activeSample = SAMPLE_REQUESTS.find((s) => s.id === selectedSampleId);
      if (!activeSample || activeSample.text !== value) {
        setSelectedSampleId(null);
        setLoadedSampleNotice(null);
      }
    }
    if (validationError) setValidationError(null);
  }

  function handleSelectSample(id: SampleCategoryId, title: string, text: string) {
    setSelectedSampleId(id);
    setRequestText(text);
    setLoadedSampleNotice(`"${title}" sample loaded into the request box.`);
    setValidationError(null);
    setGenerationError(null);
  }

  function handleLoadDefaultSample() {
    const first = SAMPLE_REQUESTS[0];
    handleSelectSample(first.id, first.title, first.text);
    document.getElementById("request-input")?.scrollIntoView({ behavior: "smooth" });
  }

  function handleClearInput() {
    abortControllerRef.current?.abort();
    setRequestText("");
    setSelectedSampleId(null);
    setLoadedSampleNotice(null);
    setValidationError(null);
    setGenerationError(null);
    setIsLoading(false);
  }

  function handleResetAnalysis() {
    abortControllerRef.current?.abort();
    setRequestText("");
    setSelectedSampleId(null);
    setLoadedSampleNotice(null);
    setGeneratedBrief(null);
    setEditableBrief(null);
    setEditingSavedProjectId(null);
    setHasEdits(false);
    setValidationError(null);
    setGenerationError(null);
    setIsLoading(false);
    document.getElementById("request-input")?.scrollIntoView({ behavior: "smooth" });
  }

  async function runAnalysis() {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setValidationError(null);
    setGenerationError(null);
    setIsLoading(true);

    try {
      const result = await generateProjectBrief(
        requestText,
        controller.signal,
        "auto"
      );
      if (controller.signal.aborted) return;

      setGeneratedBrief(cloneBrief(result));
      setEditableBrief(cloneBrief(result));
      setEditingSavedProjectId(null);
      setHasEdits(false);

      requestAnimationFrame(() => {
        document.getElementById("brief-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;

      if (error instanceof BriefValidationError) {
        setValidationError(error);
      } else if (error instanceof AiServiceError) {
        setGenerationError(error);
      } else {
        setGenerationError(
          new AiServiceError(
            error instanceof Error && error.message
              ? error.message
              : "Unexpected error during brief generation."
          )
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }

  function handleSaveCurrentToProject() {
    if (!editableBrief) return;
    const now = new Date().toISOString();

    if (editingSavedProjectId) {
      const existing = projects.find((p) => p.id === editingSavedProjectId);
      if (existing) {
        const updated: SavedProject = {
          ...existing,
          updatedAt: now,
          brief: cloneBrief(editableBrief),
          versions: [
            {
              versionId: `ver-${Date.now()}`,
              createdAt: now,
              label: `Saved edit (${new Date().toLocaleTimeString()})`,
              originalRequestText: editableBrief.originalRequestText,
              briefSnapshot: cloneBrief(editableBrief),
            },
            ...existing.versions,
          ],
        };
        persistProject(updated);
        setActiveProjectId(updated.id);
        return;
      }
    }

    const newProject: SavedProject = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: editableBrief.briefTitle,
      status:
        editableBrief.completeness.score >= 75
          ? "Ready for Proposal"
          : "In Discovery",
      createdAt: now,
      updatedAt: now,
      originalRequestText: editableBrief.originalRequestText,
      brief: cloneBrief(editableBrief),
      versions: [
        {
          versionId: `ver-${Date.now()}`,
          createdAt: now,
          label: "Initial brief",
          originalRequestText: editableBrief.originalRequestText,
          briefSnapshot: cloneBrief(editableBrief),
        },
      ],
      scopeDiffs: [],
      proposal: null,
      meetingNotes: [],
      estimation: null,
    };
    persistProject(newProject);
    setEditingSavedProjectId(newProject.id);
    setActiveProjectId(newProject.id);
  }

  function handleRenameProject(id: string, name: string) {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    persistProject({ ...target, name, updatedAt: new Date().toISOString() });
  }

  function handleUpdateProjectStatus(id: string, status: ProjectStatus) {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    persistProject({ ...target, status, updatedAt: new Date().toISOString() });
  }

  function handleDeleteProject(id: string) {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveLocalProjects(next);
      return next;
    });
    if (activeProjectId === id) setActiveProjectId(null);
    if (editingSavedProjectId === id) setEditingSavedProjectId(null);
    if (health.databaseConfigured) {
      void deleteProjectFromServer(id).catch(() => {});
    }
  }

  function handleClearSavedProjects() {
    const ids = projects.map((p) => p.id);
    clearLocalProjects();
    setProjects([]);
    setActiveProjectId(null);
    setEditingSavedProjectId(null);
    if (health.databaseConfigured) {
      ids.forEach((id) => {
        void deleteProjectFromServer(id).catch(() => {});
      });
    }
  }

  function handleSaveVersionSnapshot(id: string, label = "Manual snapshot") {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const now = new Date().toISOString();
    persistProject({
      ...target,
      updatedAt: now,
      versions: [
        {
          versionId: `ver-${Date.now()}`,
          createdAt: now,
          label,
          originalRequestText: target.originalRequestText,
          briefSnapshot: cloneBrief(target.brief),
        },
        ...target.versions,
      ],
    });
  }

  function handleRestoreVersion(projectId: string, versionId: string) {
    const target = projects.find((p) => p.id === projectId);
    const ver = target?.versions.find((v) => v.versionId === versionId);
    if (!target || !ver) return;
    const restored = cloneBrief(ver.briefSnapshot);
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      brief: restored,
    });
    if (editingSavedProjectId === projectId) {
      setEditableBrief(cloneBrief(restored));
    }
  }

  function handleAddScopeDiff(projectId: string, diff: ScopeDiffReport) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      scopeDiffs: [diff, ...target.scopeDiffs],
    });
  }

  function handleSaveProposal(projectId: string, proposal: ProposalDocument) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      proposal,
    });
  }

  function handleAddMeetingNotes(
    projectId: string,
    analysis: MeetingNotesAnalysis
  ) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      meetingNotes: [analysis, ...target.meetingNotes],
    });
  }

  function handleSaveEstimation(projectId: string, estimation: EstimationDraft) {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    persistProject({
      ...target,
      updatedAt: new Date().toISOString(),
      estimation,
    });
  }

  function handleLoadProjectIntoEditor(project: SavedProject) {
    setRequestText(project.originalRequestText);
    setGeneratedBrief(cloneBrief(project.brief));
    setEditableBrief(cloneBrief(project.brief));
    setEditingSavedProjectId(project.id);
    setHasEdits(false);
    setActiveView("new-analysis");
    requestAnimationFrame(() => {
      document.getElementById("brief-results")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  function handleToggleReadiness(key: ReadinessKey) {
    updateActiveBrief((prev) => {
      const originalSnapshot = generatedBrief?.readinessChecklist.find(
        (item) => item.key === key
      );
      const nextReadiness = prev.readinessChecklist.map((item) => {
        if (item.key !== key) return item;
        const nextCompleted = !item.completed;
        const nextConfirmedBy: "request" | "user" | "pending" = nextCompleted
          ? originalSnapshot?.confirmedBy === "request"
            ? "request"
            : "user"
          : "pending";
        return {
          ...item,
          completed: nextCompleted,
          confirmedBy: nextConfirmedBy,
        };
      });

      const nextCompleteness = computeCompletenessAssessment(
        nextReadiness,
        prev.unclearInformation.length,
        prev.missingDecisions.length,
        prev.scopeRisks
      );

      return {
        ...prev,
        readinessChecklist: nextReadiness,
        completeness: nextCompleteness,
      };
    });
  }

  function handleUpdateSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string,
    text: string
  ) {
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: prev[section].map((item) =>
        item.id === itemId ? { ...item, text } : item
      ),
    }));
  }

  function handleAddSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps"
  ): string {
    const id = `${section}-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: [...prev[section], { id, text: "" }],
    }));
    return id;
  }

  function handleRemoveSimpleItem(
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string
  ) {
    updateActiveBrief((prev) => ({
      ...prev,
      [section]: prev[section].filter((item) => item.id !== itemId),
    }));
  }

  return (
    <div id="top" className="flex min-h-screen flex-col bg-[#f4f7fb] dark:bg-[#090e1a]">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        savedProjectsCount={projects.length}
      />

      {activeView === "new-analysis" && <HeroSection />}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {activeView === "dashboard" && (
          <DashboardHomeView
            projects={projects}
            onNavigate={setActiveView}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setActiveView("projects");
            }}
          />
        )}

        {activeView === "new-analysis" && (
          <div className="space-y-8">
            <RequestInputPanel
              requestText={requestText}
              selectedSampleId={selectedSampleId}
              loadedSampleNotice={loadedSampleNotice}
              onChangeRequestText={handleChangeRequestText}
              onSelectSample={handleSelectSample}
              onUseValidationExample={(example) => {
                setRequestText(example);
                setValidationError(null);
              }}
              onClear={handleClearInput}
              onGenerate={() => runAnalysis()}
              isLoading={isLoading}
              validationError={validationError}
            />

            <BriefResultsSection
              brief={editableBrief}
              isLoading={isLoading}
              generationError={generationError}
              hasEdits={hasEdits}
              isSavedProject={Boolean(editingSavedProjectId)}
              onRetry={() => runAnalysis()}
              onDismissError={() => setGenerationError(null)}
              onLoadDefaultSample={handleLoadDefaultSample}
              onSaveProject={handleSaveCurrentToProject}
              onResetAnalysis={handleResetAnalysis}
              onRevertEdits={() => {
                if (!generatedBrief) return;
                setEditableBrief(cloneBrief(generatedBrief));
                setHasEdits(false);
              }}
              onUpdateTitle={(briefTitle) =>
                updateActiveBrief((prev) => ({ ...prev, briefTitle }))
              }
              onUpdateSummary={(executiveSummary) =>
                updateActiveBrief((prev) => ({ ...prev, executiveSummary }))
              }
              onUpdateObjective={(projectObjective) =>
                updateActiveBrief((prev) => ({ ...prev, projectObjective }))
              }
              onUpdateAudience={(targetAudience) =>
                updateActiveBrief((prev) => ({ ...prev, targetAudience }))
              }
              onUpdatePriorityAction={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  priorityActions: prev.priorityActions.map((item) =>
                    item.id === itemId ? { ...item, ...patch } : item
                  ),
                }))
              }
              onToggleReadiness={handleToggleReadiness}
              onUpdateRequirement={(itemId, text) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: prev.confirmedRequirements.map((item) =>
                    item.id === itemId ? { ...item, text } : item
                  ),
                }))
              }
              onAddRequirement={() => {
                const id = `req-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: [
                    ...prev.confirmedRequirements,
                    {
                      id,
                      text: "",
                      sourceQuote: null,
                      evidenceStatus: "unverified",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveRequirement={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  confirmedRequirements: prev.confirmedRequirements.filter(
                    (item) => item.id !== itemId
                  ),
                }))
              }
              onUpdateSimpleItem={handleUpdateSimpleItem}
              onAddSimpleItem={handleAddSimpleItem}
              onRemoveSimpleItem={handleRemoveSimpleItem}
              onUpdateRisk={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: prev.scopeRisks.map((r) =>
                    r.id === itemId ? { ...r, ...patch } : r
                  ),
                }))
              }
              onAddRisk={() => {
                const id = `risk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: [
                    ...prev.scopeRisks,
                    {
                      id,
                      title: "",
                      severity: "Medium",
                      whyItMatters: "",
                      sourceEvidence: null,
                    },
                  ],
                }));
                return id;
              }}
              onRemoveRisk={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  scopeRisks: prev.scopeRisks.filter((r) => r.id !== itemId),
                }))
              }
              onUpdateAssumption={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: prev.assumptionsToConfirm.map((a) =>
                    a.id === itemId ? { ...a, ...patch } : a
                  ),
                }))
              }
              onAddAssumption={() => {
                const id = `asm-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: [
                    ...prev.assumptionsToConfirm,
                    {
                      id,
                      feature: "",
                      rationale: "",
                      statusLabel: "Not specified — confirm before including",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveAssumption={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  assumptionsToConfirm: prev.assumptionsToConfirm.filter(
                    (a) => a.id !== itemId
                  ),
                }))
              }
              onUpdateDeliverableText={(itemId, text) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
                    d.id === itemId ? { ...d, text } : d
                  ),
                }))
              }
              onToggleDeliverable={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.map((d) =>
                    d.id === itemId ? { ...d, completed: !d.completed } : d
                  ),
                }))
              }
              onAddDeliverable={() => {
                const id = `del-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: [
                    ...prev.deliverablesChecklist,
                    { id, text: "", completed: false },
                  ],
                }));
                return id;
              }}
              onRemoveDeliverable={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  deliverablesChecklist: prev.deliverablesChecklist.filter(
                    (d) => d.id !== itemId
                  ),
                }))
              }
              onUpdateQuestion={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: prev.questionsForClient.map((q) =>
                    q.id === itemId ? { ...q, ...patch } : q
                  ),
                }))
              }
              onAddQuestion={() => {
                const id = `q-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: [
                    ...prev.questionsForClient,
                    {
                      id,
                      question: "",
                      priority: "Medium",
                      reason: "",
                      status: "Pending",
                      answerNotes: "",
                    },
                  ],
                }));
                return id;
              }}
              onRemoveQuestion={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  questionsForClient: prev.questionsForClient.filter(
                    (q) => q.id !== itemId
                  ),
                }))
              }
              onUpdateEvidence={(itemId, patch) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: prev.originalRequestEvidence.map((item) => {
                    if (item.id !== itemId) return item;
                    const nextQuote =
                      patch.quote !== undefined ? patch.quote : item.quote;
                    const verified = isMeaningfulEvidenceQuote(
                      prev.originalRequestText,
                      nextQuote
                    );
                    return { ...item, ...patch, verified };
                  }),
                }))
              }
              onAddEvidence={() => {
                const id = `evi-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: [
                    ...prev.originalRequestEvidence,
                    { id, label: "Manual note", quote: "", verified: false },
                  ],
                }));
                return id;
              }}
              onRemoveEvidence={(itemId) =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  originalRequestEvidence: prev.originalRequestEvidence.filter(
                    (item) => item.id !== itemId
                  ),
                }))
              }
              onUpdateClientMessage={(clientMessageDraft) =>
                updateActiveBrief((prev) => ({ ...prev, clientMessageDraft }))
              }
              onRegenerateClientMessage={() =>
                updateActiveBrief((prev) => ({
                  ...prev,
                  clientMessageDraft: buildClientMessageDraft(
                    prev.briefTitle,
                    prev.questionsForClient,
                    prev.missingDecisions
                  ),
                }))
              }
            />
          </div>
        )}

        {activeView === "projects" && (
          <MyProjectsView
            projects={projects}
            activeProjectId={activeProjectId}
            modePreference="auto"
            onSelectProject={setActiveProjectId}
            onNewProjectFromAnalysis={() => {
              handleResetAnalysis();
              setActiveView("new-analysis");
            }}
            onLoadProjectIntoEditor={handleLoadProjectIntoEditor}
            onRenameProject={handleRenameProject}
            onUpdateProjectStatus={handleUpdateProjectStatus}
            onDeleteProject={handleDeleteProject}
            onSaveVersionSnapshot={handleSaveVersionSnapshot}
            onRestoreVersion={handleRestoreVersion}
            onAddScopeDiff={handleAddScopeDiff}
            onSaveProposal={handleSaveProposal}
            onAddMeetingNotes={handleAddMeetingNotes}
            onSaveEstimation={handleSaveEstimation}
          />
        )}

        {activeView === "templates" && (
          <TemplatesView
            onUseTemplate={(id, title, text) => {
              handleSelectSample(id, title, text);
              setActiveView("new-analysis");
            }}
          />
        )}

        {activeView === "settings" && (
          <SettingsView
            projects={projects}
            onClearSavedProjects={handleClearSavedProjects}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#0d1424]">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            BriefReady — Structured project briefs &amp; scoping workspace
          </span>
          <span>
            Built for freelancers and small teams
          </span>
        </div>
      </footer>
    </div>
  );
}
