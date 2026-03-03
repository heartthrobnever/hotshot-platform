import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LocationUpdateRequest } from "@/types/database";

// POST /api/users/location - Update driver's current location
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "driver") {
    return NextResponse.json({ error: "Driver access required" }, { status: 403 });
  }

  try {
    const body: LocationUpdateRequest = await request.json();

    const supabase = createAdminClient();

    await supabase
      .from("users")
      .update({
        current_lat: body.lat,
        current_lng: body.lng,
        location_updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    return NextResponse.json({ status: "ok", lat: body.lat, lng: body.lng });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
