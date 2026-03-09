import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/loads/:id/accept - Driver accepts an assigned load
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "driver") {
    return NextResponse.json({ error: "Driver access required" }, { status: 403 });
  }

  const { id: loadId } = await params;
  const supabase = createAdminClient();

  const { data: load, error } = await supabase
    .from("loads")
    .select("*")
    .eq("id", loadId)
    .eq("driver_id", user.id)
    .single();

  if (error || !load) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  if (load.status !== "assigned") {
    return NextResponse.json(
      { error: "Load is not in assigned status" },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("loads")
    .update({ status: "accepted" })
    .eq("id", loadId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: "Failed to accept load" }, { status: 500 });
  }

  return NextResponse.json(updated);
}
