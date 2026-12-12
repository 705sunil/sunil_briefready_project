"use client";

import {
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  LayoutTemplate,
  PlusCircle,
  Settings,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { AppSectionView } from "@/types/workspace";

interface HeaderProps {
  activeView: AppSectionView;
  onChangeView: (view: AppSectionView) => void;
  savedProjectsCount: number;
}

const NAV_ITEMS: Array<{
  id: AppSectionView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "new-analysis", label: "New Analysis", icon: PlusCircle },
  { id: "projects", label: "My Projects", icon: FolderKanban },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Header({
  activeView,
  onChangeView,
  savedProjectsCount,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0d1424]/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onChangeView("new-analysis")}
          className="group flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1f3a] via-[#133863] to-teal-700 text-teal-200 shadow-sm transition-transform duration-150 group-hover:scale-105 dark:from-teal-700 dark:to-sky-800 dark:text-white"
            aria-hidden="true"
          >
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-[#0b1f3a] dark:text-white">
              BriefReady
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 lg:block">
              Project Scoping Workspace
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav aria-label="Workspace navigation" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#0b1f3a] text-white shadow-2xs dark:bg-teal-600 dark:text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#0b1f3a] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === "projects" && savedProjectsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active
                        ? "bg-teal-500/30 text-teal-100 dark:bg-white/20 dark:text-white"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {savedProjectsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Theme Toggle */}
        <div className="flex items-center">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <div className="sm:hidden">
            <ThemeToggle compact />
          </div>
        </div>
      </div>

      {/* Mobile Nav */}
      <nav
        aria-label="Mobile workspace navigation"
        className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 dark:border-slate-800 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[#0b1f3a] text-white dark:bg-teal-600"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
              {item.id === "projects" && savedProjectsCount > 0 && (
                <span className="rounded-full bg-teal-600/20 px-1.5 text-[10px]">
                  {savedProjectsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
