import { NextRequest, NextResponse } from "next/server";
import {
  deleteProjectInSupabase,
  isSupabaseConfigured,
} from "@/lib/storage/supabase-server";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { code: "SUPABASE_NOT_CONFIGURED", error: "Supabase credentials are not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!id || id.length > 120) {
    return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
  }

  try {
    await deleteProjectInSupabase(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to delete project.",
      },
      { status: 502 }
    );
  }
}
