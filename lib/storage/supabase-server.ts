import type { SavedProject } from "@/types/workspace";

interface SupabaseConfig {
  url: string;
  key: string;
}

export function getSupabaseServerConfig(
  env: Record<string, string | undefined> = process.env
): SupabaseConfig | null {
  const url =
    env.SUPABASE_URL?.trim() || env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const key =
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

export function isSupabaseConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getSupabaseServerConfig(env) !== null;
}

function getHeaders(key: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

export async function listProjectsFromSupabase(): Promise<SavedProject[]> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) throw new Error("Supabase is not configured.");

  const res = await fetch(
    `${cfg.url}/rest/v1/briefready_projects?select=id,name,status,created_at,updated_at,payload&order=updated_at.desc`,
    {
      method: "GET",
      headers: getHeaders(cfg.key),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error(`Supabase list failed with HTTP ${res.status}`);
  }

  const rows = (await res.json()) as Array<{ payload: SavedProject }>;
  return rows.map((r) => r.payload);
}

export async function upsertProjectInSupabase(
  project: SavedProject
): Promise<SavedProject> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) throw new Error("Supabase is not configured.");

  const res = await fetch(`${cfg.url}/rest/v1/briefready_projects`, {
    method: "POST",
    headers: {
      ...getHeaders(cfg.key),
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify({
      id: project.id,
      name: project.name,
      status: project.status,
      created_at: project.createdAt,
      updated_at: project.updatedAt,
      payload: project,
    }),
  });

  if (!res.ok) {
    throw new Error(`Supabase upsert failed with HTTP ${res.status}`);
  }

  return project;
}

export async function deleteProjectInSupabase(id: string): Promise<void> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) throw new Error("Supabase is not configured.");

  const res = await fetch(
    `${cfg.url}/rest/v1/briefready_projects?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: getHeaders(cfg.key),
    }
  );

  if (!res.ok) {
    throw new Error(`Supabase delete failed with HTTP ${res.status}`);
  }
}
