import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/users/me - Get current user's profile with company info
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: profile, error } = await supabase
    .from("users")
    .select("id, email, first_name, last_name, phone, role, company_id, is_active, is_verified, created_at, current_lat, current_lng, company:companies(*)")
    .eq("id", user.id)
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }

  return NextResponse.json(profile);
}
