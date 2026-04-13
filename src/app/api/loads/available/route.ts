import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/loads/available - Get available loads for dispatchers and drivers
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "dispatcher" && user.role !== "driver") {
    return NextResponse.json(
      { error: "Only dispatchers and drivers can browse available loads" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const originState = searchParams.get("origin_state");
  const destState = searchParams.get("dest_state");
  const minRate = searchParams.get("min_rate");
  const trailerType = searchParams.get("trailer_type");

  const supabase = createAdminClient();

  let query = supabase
    .from("loads")
    .select("*")
    .eq("status", "posted")
    .order("posted_at", { ascending: false });

  if (originState) query = query.eq("origin_state", originState.toUpperCase());
  if (destState) query = query.eq("dest_state", destState.toUpperCase());
  if (minRate) query = query.gte("rate_offered", parseFloat(minRate));
  if (trailerType) query = query.eq("trailer_type_required", trailerType);

  const { data: loads, error } = await query;

  if (error) {
    return NextResponse.json({ error: "Failed to fetch loads" }, { status: 500 });
  }

  return NextResponse.json(loads);
}
