import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { v4 as uuidv4 } from "uuid";
import type { LoadCreateRequest } from "@/types/database";

function generateReferenceNumber(): string {
  return `HS-${uuidv4().slice(0, 8).toUpperCase()}`;
}

// POST /api/loads - Create a new load (Shipper only)
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "shipper") {
    return NextResponse.json({ error: "Shipper access required" }, { status: 403 });
  }
  if (!user.company_id) {
    return NextResponse.json({ error: "User must belong to a company" }, { status: 400 });
  }

  try {
    const body: LoadCreateRequest = await request.json();

    if (!body.origin_address || !body.origin_city || !body.origin_state ||
        !body.dest_address || !body.dest_city || !body.dest_state ||
        !body.pickup_date || !body.weight_lbs || !body.rate_offered) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: load, error } = await supabase
      .from("loads")
      .insert({
        reference_number: generateReferenceNumber(),
        shipper_company_id: user.company_id,
        status: "draft",
        origin_company_name: body.origin_company_name,
        origin_address: body.origin_address,
        origin_city: body.origin_city,
        origin_state: body.origin_state,
        origin_zip: body.origin_zip,
        origin_contact_name: body.origin_contact_name,
        origin_contact_phone: body.origin_contact_phone,
        dest_company_name: body.dest_company_name,
        dest_address: body.dest_address,
        dest_city: body.dest_city,
        dest_state: body.dest_state,
        dest_zip: body.dest_zip,
        dest_contact_name: body.dest_contact_name,
        dest_contact_phone: body.dest_contact_phone,
        pickup_date: body.pickup_date,
        pickup_window_start: body.pickup_window_start,
        pickup_window_end: body.pickup_window_end,
        delivery_date: body.delivery_date,
        description: body.description,
        weight_lbs: body.weight_lbs,
        piece_count: body.piece_count,
        commodity_type: body.commodity_type,
        trailer_type_required: body.trailer_type_required,
        requires_tarping: body.requires_tarping ?? false,
        requires_chains: body.requires_chains ?? false,
        hazmat: body.hazmat ?? false,
        special_instructions: body.special_instructions,
        rate_offered: body.rate_offered,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: "Failed to create load" }, { status: 500 });
    }

    return NextResponse.json(load, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// GET /api/loads/:id - Get a specific load
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const loadId = searchParams.get("id");

  if (!loadId) {
    return NextResponse.json({ error: "Load ID required" }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: load, error } = await supabase
    .from("loads")
    .select("*, shipper_company:companies!loads_shipper_company_id_fkey(*), trucking_company:companies!loads_trucking_company_id_fkey(*)")
    .eq("id", loadId)
    .single();

  if (error || !load) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  // Check access
  let hasAccess = false;
  if (user.role === "admin") hasAccess = true;
  else if (user.role === "shipper") hasAccess = load.shipper_company_id === user.company_id;
  else if (user.role === "dispatcher") {
    hasAccess = load.status === "posted" || load.trucking_company_id === user.company_id;
  } else if (user.role === "driver") hasAccess = load.driver_id === user.id;

  if (!hasAccess) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  return NextResponse.json(load);
}
