import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isSupabaseConfigured,
  listProjectsFromSupabase,
  upsertProjectInSupabase,
} from "@/lib/storage/supabase-server";
import type { SavedProject } from "@/types/workspace";

const ProjectPayloadSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  status: z.enum(["Draft", "In Discovery", "Ready for Proposal", "Approved"]),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  originalRequestText: z.string().max(20_000),
  brief: z.record(z.string(), z.unknown()),
  versions: z.array(z.record(z.string(), z.unknown())),
  scopeDiffs: z.array(z.record(z.string(), z.unknown())),
  proposal: z.record(z.string(), z.unknown()).nullable(),
  meetingNotes: z.array(z.record(z.string(), z.unknown())),
  estimation: z.record(z.string(), z.unknown()).nullable(),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { code: "SUPABASE_NOT_CONFIGURED", error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  try {
    const projects = await listProjectsFromSupabase();
    return NextResponse.json({ projects });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to load projects from database.",
      },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { code: "SUPABASE_NOT_CONFIGURED", error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ProjectPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid project payload." },
      { status: 400 }
    );
  }

  try {
    const saved = await upsertProjectInSupabase(parsed.data as unknown as SavedProject);
    return NextResponse.json({ project: saved });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to save project to database.",
      },
      { status: 502 }
    );
  }
}
