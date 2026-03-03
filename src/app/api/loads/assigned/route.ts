import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/loads/assigned - Get loads assigned to this driver
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "driver") {
    return NextResponse.json({ error: "Driver access required" }, { status: 403 });
  }

  const supabase = createAdminClient();

  const { data: loads, error } = await supabase
    .from("loads")
    .select("*")
    .eq("driver_id", user.id)
    .in("status", ["assigned", "accepted", "picked_up", "in_transit"])
    .order("pickup_date", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Failed to fetch loads" }, { status: 500 });
  }

  return NextResponse.json(loads);
}
