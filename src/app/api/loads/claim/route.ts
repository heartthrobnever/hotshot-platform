import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLATFORM_FEE_PERCENT } from "@/lib/constants";
import type { ClaimLoadRequest } from "@/types/database";

// POST /api/loads/claim - Claim a load (Dispatcher only)
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "dispatcher") {
    return NextResponse.json({ error: "Dispatcher access required" }, { status: 403 });
  }
  if (!user.company_id) {
    return NextResponse.json({ error: "User must belong to a company" }, { status: 400 });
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

    const { data: updated, error: updateError } = await supabase
      .from("loads")
      .update({
        trucking_company_id: user.company_id,
        status: "claimed",
        claimed_at: new Date().toISOString(),
        rate_agreed: rateAgreed,
        platform_fee: platformFee,
      })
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
