import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/users/drivers/search?q=<name>
// Returns independent drivers (no company) matching the search query.
// Requires at least 2 characters to prevent bulk enumeration.
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "dispatcher") {
    return NextResponse.json({ error: "Dispatcher access required" }, { status: 403 });
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json([], { status: 200 });
  }

  const supabase = createAdminClient();

  // Search independent drivers (company_id IS NULL) by first or last name.
  // ilike on a concatenation isn't available in the Supabase JS client,
  // so we run two parallel OR queries and deduplicate.
  const { data, error } = await supabase
    .from("users")
    .select("id, email, first_name, last_name, phone")
    .is("company_id", null)
    .eq("role", "driver")
    .eq("is_active", true)
    .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
    .limit(20);

  if (error) {
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}
