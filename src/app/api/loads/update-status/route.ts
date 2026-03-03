import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { VALID_LOAD_TRANSITIONS } from "@/lib/constants";
import type { UpdateLoadStatusRequest } from "@/types/database";

// POST /api/loads/update-status - Driver updates load status
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "driver") {
    return NextResponse.json({ error: "Driver access required" }, { status: 403 });
  }

  try {
    const body: UpdateLoadStatusRequest = await request.json();

    const supabase = createAdminClient();

    const { data: load, error } = await supabase
      .from("loads")
      .select("*")
      .eq("id", body.load_id)
      .eq("driver_id", user.id)
      .single();

    if (error || !load) {
      return NextResponse.json({ error: "Load not found" }, { status: 404 });
    }

    // Validate status transition
    const validNext = VALID_LOAD_TRANSITIONS[load.status] || [];
    if (!validNext.includes(body.status)) {
      return NextResponse.json(
        { error: `Cannot transition from '${load.status}' to '${body.status}'` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { status: body.status };

    if (body.status === "picked_up") updates.picked_up_at = now;
    if (body.status === "delivered") updates.delivered_at = now;

    // Update load
    const { data: updated, error: updateError } = await supabase
      .from("loads")
      .update(updates)
      .eq("id", body.load_id)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: "Failed to update load" }, { status: 500 });
    }

    // Create status update record
    await supabase.from("load_status_updates").insert({
      load_id: load.id,
      user_id: user.id,
      status: body.status,
      notes: body.notes,
      lat: body.lat,
      lng: body.lng,
    });

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
