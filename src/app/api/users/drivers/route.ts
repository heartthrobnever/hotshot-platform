import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPassword } from "@/lib/auth";

// GET /api/users/drivers - Get all drivers in dispatcher's company
export async function GET(request: NextRequest) {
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

  const supabase = createAdminClient();

  const { data: drivers, error } = await supabase
    .from("users")
    .select("id, email, first_name, last_name, phone, role, company_id, is_active, is_verified, created_at")
    .eq("company_id", user.company_id)
    .eq("role", "driver")
    .eq("is_active", true);

  if (error) {
    return NextResponse.json({ error: "Failed to fetch drivers" }, { status: 500 });
  }

  return NextResponse.json(drivers);
}

// POST /api/users/drivers - Add a driver to the dispatcher's company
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
    const body = await request.json();

    if (!body.email || !body.first_name || !body.last_name) {
      return NextResponse.json(
        { error: "Email, first_name, and last_name are required" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Check if email exists
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", body.email)
      .single();

    if (existing) {
      return NextResponse.json({ error: "Email already registered" }, { status: 400 });
    }

    const hashedPassword = await hashPassword(body.password || "changeme123");

    const { data: driver, error } = await supabase
      .from("users")
      .insert({
        email: body.email,
        hashed_password: hashedPassword,
        first_name: body.first_name,
        last_name: body.last_name,
        phone: body.phone || null,
        role: "driver",
        company_id: user.company_id,
      })
      .select("id, email, first_name, last_name, phone, role, company_id, is_active, is_verified, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: "Failed to create driver" }, { status: 500 });
    }

    return NextResponse.json(driver, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
