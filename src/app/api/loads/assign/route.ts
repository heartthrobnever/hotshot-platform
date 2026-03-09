import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AssignDriverRequest } from "@/types/database";

// POST /api/loads/assign - Assign a driver to a claimed load (Dispatcher only)
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "dispatcher") {
    return NextResponse.json({ error: "Dispatcher access required" }, { status: 403 });
  }

  try {
    const body: AssignDriverRequest = await request.json();

    const supabase = createAdminClient();

    // Verify load belongs to dispatcher's company
    const { data: load, error } = await supabase
      .from("loads")
      .select("*")
      .eq("id", body.load_id)
      .eq("trucking_company_id", user.company_id)
      .single();

    if (error || !load) {
      return NextResponse.json({ error: "Load not found" }, { status: 404 });
    }

    if (load.status !== "claimed") {
      return NextResponse.json(
        { error: "Load must be claimed before assigning driver" },
        { status: 400 }
      );
    }

    // Verify driver belongs to same company
    const { data: driver, error: driverError } = await supabase
      .from("users")
      .select("id")
      .eq("id", body.driver_id)
      .eq("company_id", user.company_id)
      .eq("role", "driver")
      .single();

    if (driverError || !driver) {
      return NextResponse.json(
        { error: "Driver not found or not in your company" },
        { status: 400 }
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("loads")
      .update({
        driver_id: driver.id,
        status: "assigned",
        assigned_at: new Date().toISOString(),
      })
      .eq("id", body.load_id)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: "Failed to assign driver" }, { status: 500 });
    }

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
