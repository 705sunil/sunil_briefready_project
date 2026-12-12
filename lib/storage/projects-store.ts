import type { SavedProject } from "@/types/workspace";

const LOCAL_STORAGE_KEY = "briefready.projects.v1";

export function loadLocalProjects(): SavedProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedProject[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalProjects(projects: SavedProject[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearLocalProjects(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchProjectsFromServer(): Promise<SavedProject[]> {
  const res = await fetch("/api/projects", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Database fetch failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { projects?: SavedProject[] };
  return data.projects ?? [];
}

export async function saveProjectToServer(project: SavedProject): Promise<SavedProject> {
  const res = await fetch("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!res.ok) {
    throw new Error(`Database save failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { project: SavedProject };
  return data.project;
}

export async function deleteProjectFromServer(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Database delete failed (HTTP ${res.status})`);
  }
}
