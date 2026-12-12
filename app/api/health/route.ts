import { NextResponse } from "next/server";
import { getAiRuntimeConfig } from "@/lib/ai/provider";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";

export async function GET() {
  const ai = getAiRuntimeConfig();
  const dbConfigured = isSupabaseConfigured();

  return NextResponse.json({
    aiConfigured: Boolean(ai.provider && ai.apiKey),
    aiProvider: ai.provider,
    aiModel: ai.provider ? ai.model : null,
    databaseConfigured: dbConfigured,
    databaseProvider: dbConfigured ? "supabase" : null,
  });
}
