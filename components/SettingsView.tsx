"use client";

import { useState } from "react";
import { Download, Palette, Trash2 } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { SavedProject } from "@/types/workspace";

interface SettingsViewProps {
  projects: SavedProject[];
  onClearSavedProjects: () => void;
}

export function SettingsView({
  projects,
  onClearSavedProjects,
}: SettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  function handleExportBackup() {
    const blob = new Blob([JSON.stringify(projects, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `briefready-projects-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111a2e]">
        <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] dark:text-white">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Customize your workspace appearance and manage your saved project backups.
        </p>
      </div>

      {/* Appearance / Theme */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                Appearance
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Choose Light, Dark, or follow your operating system preference. Your choice is saved automatically.
            </p>
          </div>

          <ThemeToggle />
        </div>
      </div>

      {/* Backup & Saved Data Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e] sm:p-6">
        <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
          Project Data &amp; Backup
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Export your saved project briefs as JSON or clear your saved workspace items.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={projects.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export All Projects JSON ({projects.length})
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={projects.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Saved Projects
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 dark:border-rose-900/70 dark:bg-rose-950/50">
              <span className="text-xs font-medium text-rose-800 dark:text-rose-200">
                Delete all {projects.length} saved projects?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearSavedProjects();
                  setConfirmClear(false);
                }}
                className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
