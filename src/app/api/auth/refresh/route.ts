import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { decodeToken, createTokens } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.refresh_token) {
      return NextResponse.json(
        { error: "Refresh token is required" },
        { status: 400 }
      );
    }

    const payload = decodeToken(body.refresh_token);

    if (payload.type !== "refresh") {
      return NextResponse.json(
        { error: "Invalid token type" },
        { status: 401 }
      );
    }

    const supabase = createAdminClient();

    const { data: user, error } = await supabase
      .from("users")
      .select("id, email, role, is_active")
      .eq("id", payload.sub)
      .single();

    if (error || !user || !user.is_active) {
      return NextResponse.json(
        { error: "Invalid user" },
        { status: 401 }
      );
    }

    const tokens = createTokens(user.id, user.email, user.role);

    return NextResponse.json(tokens);
  } catch {
    return NextResponse.json(
      { error: "Invalid token" },
      { status: 401 }
    );
  }
}
