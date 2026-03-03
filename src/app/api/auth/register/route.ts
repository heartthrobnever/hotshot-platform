import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPassword, createTokens } from "@/lib/auth";
import type { RegisterRequest, UserRole } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const body: RegisterRequest = await request.json();

    // Validate required fields
    if (!body.email || !body.password || !body.first_name || !body.last_name || !body.role) {
      return NextResponse.json(
        { error: "Missing required fields: email, password, first_name, last_name, role" },
        { status: 400 }
      );
    }

    if (body.password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    const validRoles: UserRole[] = ["admin", "shipper", "dispatcher", "driver"];
    if (!validRoles.includes(body.role)) {
      return NextResponse.json(
        { error: "Invalid role" },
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
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 400 }
      );
    }

    let companyId: string | null = null;

    // Shippers and Dispatchers need a company
    if (body.role === "shipper" || body.role === "dispatcher") {
      if (!body.company_name) {
        return NextResponse.json(
          { error: "Company name required for shippers and dispatchers" },
          { status: 400 }
        );
      }

      const companyType = body.role === "shipper" ? "shipper" : "trucking";
      const { data: company, error: companyError } = await supabase
        .from("companies")
        .insert({ name: body.company_name, company_type: companyType })
        .select()
        .single();

      if (companyError) {
        console.error("Company creation error:", companyError);
        return NextResponse.json(
          { error: "Failed to create company", details: companyError.message },
          { status: 500 }
        );
      }

      companyId = company.id;
    }

    // Create user
    const hashedPassword = await hashPassword(body.password);

    const { data: user, error: userError } = await supabase
      .from("users")
      .insert({
        email: body.email,
        hashed_password: hashedPassword,
        first_name: body.first_name,
        last_name: body.last_name,
        phone: body.phone || null,
        role: body.role,
        company_id: companyId,
      })
      .select("id, email, first_name, last_name, phone, role, company_id, is_active, is_verified, created_at")
      .single();

    if (userError) {
      console.error("User creation error:", userError);
      return NextResponse.json(
        { error: "Failed to create user", details: userError.message },
        { status: 500 }
      );
    }

    // Create tokens
    const tokens = createTokens(user.id, user.email, user.role);

    return NextResponse.json(
      { ...tokens, user },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Internal server error", details: message },
      { status: 500 }
    );
  }
}
