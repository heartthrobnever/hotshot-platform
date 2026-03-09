import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/loads/my-loads - Get shipper's own loads
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "shipper") {
    return NextResponse.json({ error: "Shipper access required" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  const supabase = createAdminClient();

  let query = supabase
    .from("loads")
    .select("*")
    .eq("shipper_company_id", user.company_id)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);

  const { data: loads, error } = await query;

  if (error) {
    return NextResponse.json({ error: "Failed to fetch loads" }, { status: 500 });
  }

  return NextResponse.json(loads);
}
