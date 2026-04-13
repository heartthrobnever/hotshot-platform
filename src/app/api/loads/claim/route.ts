import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLATFORM_FEE_PERCENT } from "@/lib/constants";
import type { ClaimLoadRequest } from "@/types/database";

// POST /api/loads/claim - Claim a load
// - Dispatchers claim on behalf of their trucking company
// - Drivers (company or independent owner-operators) can claim directly
//   and auto-assign the load to themselves
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "dispatcher" && user.role !== "driver") {
    return NextResponse.json(
      { error: "Only dispatchers and drivers can claim loads" },
      { status: 403 }
    );
  }
  if (user.role === "dispatcher" && !user.company_id) {
    return NextResponse.json({ error: "Dispatcher must belong to a company" }, { status: 400 });
  }

  try {
    const body: ClaimLoadRequest = await request.json();

    const supabase = createAdminClient();

    const { data: load, error } = await supabase
      .from("loads")
      .select("*")
      .eq("id", body.load_id)
      .single();

    if (error || !load) {
      return NextResponse.json({ error: "Load not found" }, { status: 404 });
    }

    if (load.status !== "posted") {
      return NextResponse.json(
        { error: "Load is not available for claiming" },
        { status: 400 }
      );
    }

    const rateAgreed = body.offered_rate ?? load.rate_offered;
    const platformFee = rateAgreed * (PLATFORM_FEE_PERCENT / 100);

    const now = new Date().toISOString();

    // Drivers claiming directly skip the dispatcher-assign step.
    const updatePayload: Record<string, unknown> =
      user.role === "driver"
        ? {
            // If driver belongs to a trucking company, attribute the load there;
            // otherwise leave trucking_company_id NULL for independent drivers.
            trucking_company_id: user.company_id ?? null,
            driver_id: user.id,
            status: "assigned",
            claimed_at: now,
            assigned_at: now,
            rate_agreed: rateAgreed,
            platform_fee: platformFee,
          }
        : {
            trucking_company_id: user.company_id,
            status: "claimed",
            claimed_at: now,
            rate_agreed: rateAgreed,
            platform_fee: platformFee,
          };

    const { data: updated, error: updateError } = await supabase
      .from("loads")
      .update(updatePayload)
      .eq("id", body.load_id)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: "Failed to claim load" }, { status: 500 });
    }

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
