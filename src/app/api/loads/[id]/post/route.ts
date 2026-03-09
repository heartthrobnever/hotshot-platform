import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/loads/:id/post - Post a draft load to make it available
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "shipper") {
    return NextResponse.json({ error: "Shipper access required" }, { status: 403 });
  }

  const { id: loadId } = await params;
  const supabase = createAdminClient();

  const { data: load, error } = await supabase
    .from("loads")
    .select("*")
    .eq("id", loadId)
    .eq("shipper_company_id", user.company_id)
    .single();

  if (error || !load) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  if (load.status !== "draft") {
    return NextResponse.json(
      { error: `Load cannot be posted from status '${load.status}'` },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("loads")
    .update({
      status: "posted",
      posted_at: new Date().toISOString(),
    })
    .eq("id", loadId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: "Failed to post load" }, { status: 500 });
  }

  return NextResponse.json(updated);
}
