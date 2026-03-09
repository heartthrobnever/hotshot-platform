import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/messages/unread - Get all unread messages for the current user
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const supabase = createAdminClient();

  // Get loads user is involved in
  let loadsQuery = supabase.from("loads").select("id");

  if (user.role === "driver") {
    loadsQuery = loadsQuery.eq("driver_id", user.id);
  } else {
    loadsQuery = loadsQuery.or(
      `shipper_company_id.eq.${user.company_id},trucking_company_id.eq.${user.company_id}`
    );
  }

  const { data: loads, error: loadsError } = await loadsQuery;

  if (loadsError || !loads || loads.length === 0) {
    return NextResponse.json([]);
  }

  const loadIds = loads.map((l) => l.id);

  const { data: messages, error } = await supabase
    .from("messages")
    .select("*")
    .in("load_id", loadIds)
    .neq("sender_id", user.id)
    .eq("is_read", false)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to fetch messages" }, { status: 500 });
  }

  return NextResponse.json(messages);
}
