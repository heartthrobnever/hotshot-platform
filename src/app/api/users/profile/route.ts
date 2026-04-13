import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/users/profile - Get or create current user's profile
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const supabase = createAdminClient();

  // Try to fetch existing profile
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }

  if (!profile) {
    // Auto-create profile from user data
    const { data: newProfile, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: "Failed to create profile" }, { status: 500 });
    }

    // Enrich with company verification data if applicable
    const enriched = await enrichProfileWithCompanyData(supabase, newProfile, user);
    return NextResponse.json(enriched);
  }

  // Enrich with company verification data if applicable
  const enriched = await enrichProfileWithCompanyData(supabase, profile, user);
  return NextResponse.json(enriched);
}

// PATCH /api/users/profile - Update current user's profile
export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await request.json();

  // Fields that any user can update
  const allowedFields = ["bio", "avatar_url"];

  // CDL fields only for drivers
  if (user.role === "driver") {
    allowedFields.push("cdl_number", "cdl_state", "cdl_expiration");
  }

  const updates: Record<string, string | null> = {};

  for (const field of allowedFields) {
    if (field in body) {
      updates[field] = body[field];
    }
  }

  const supabase = createAdminClient();

  // Handle company verification fields (MC/DOT numbers) - update on companies table
  if ((user.role === "shipper" || user.role === "dispatcher") && user.company_id) {
    const companyUpdates: Record<string, string | null> = {};
    if ("mc_number" in body) companyUpdates.mc_number = body.mc_number;
    if ("dot_number" in body) companyUpdates.dot_number = body.dot_number;

    if (Object.keys(companyUpdates).length > 0) {
      await supabase
        .from("companies")
        .update(companyUpdates)
        .eq("id", user.company_id);
    }
  }

  if (Object.keys(updates).length === 0 && !("mc_number" in body) && !("dot_number" in body)) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  // Update profile if there are profile-level fields
  let profile;
  if (Object.keys(updates).length > 0) {
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
    }
    profile = data;
  } else {
    // Fetch current profile to return
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    profile = data;
  }

  // Enrich with company data
  const enriched = await enrichProfileWithCompanyData(supabase, profile, user);
  return NextResponse.json(enriched);
}

// Helper: add company verification info to profile response
async function enrichProfileWithCompanyData(
  supabase: ReturnType<typeof createAdminClient>,
  profile: Record<string, unknown>,
  user: { company_id: string | null; role: string }
) {
  const result: Record<string, unknown> = { ...profile, company_id: user.company_id };

  // Drivers can be independent (no company) or attached to a trucking company.
  // Shippers and dispatchers always have a company.
  if (user.company_id) {
    const { data: company } = await supabase
      .from("companies")
      .select("name, mc_number, dot_number, is_verified")
      .eq("id", user.company_id)
      .single();

    if (company) {
      result.company_name = company.name;
      if (user.role !== "driver") {
        result.mc_number = company.mc_number;
        result.dot_number = company.dot_number;
      }
      result.company_verified = company.is_verified;
    }
  }

  return result;
}
