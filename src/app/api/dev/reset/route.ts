import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST() {
  // Only allow in development
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "This endpoint is only available in development" },
      { status: 403 }
    );
  }

  const supabase = createAdminClient();

  // Delete in order to respect foreign key constraints
  const tables = [
    "messages",
    "load_status_updates",
    "loads",
    "vehicles",
    "users",
    "companies",
  ];

  const results: Record<string, string> = {};

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().gte("created_at", "1970-01-01");
    results[table] = error ? `error: ${error.message}` : "cleared";
  }

  return NextResponse.json({
    message: "All test data cleared",
    results,
  });
}
