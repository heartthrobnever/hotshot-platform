import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { calculateProfitability } from "@/lib/profitability";

// GET /api/loads/estimate?load_id=xxx
// Returns profitability estimate for a load based on the user's assigned vehicle
// and fuel prices along the route.
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const loadId = searchParams.get("load_id");
  if (!loadId) {
    return NextResponse.json({ error: "load_id required" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Fetch the load
  const { data: load, error: loadErr } = await supabase
    .from("loads")
    .select("*")
    .eq("id", loadId)
    .single();

  if (loadErr || !load) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  // Get vehicle info - either from query param or user's assigned vehicle
  const vehicleId = searchParams.get("vehicle_id") || null;

  let vehicle = null;
  if (vehicleId) {
    const { data } = await supabase
      .from("vehicles")
      .select("mpg_loaded, mpg_empty, fuel_type, cost_per_mile, tank_capacity_gallons")
      .eq("id", vehicleId)
      .single();
    vehicle = data;
  }

  // If no specific vehicle, try user's assigned vehicle or company vehicles
  if (!vehicle && user.assigned_vehicle_id) {
    const { data } = await supabase
      .from("vehicles")
      .select("mpg_loaded, mpg_empty, fuel_type, cost_per_mile, tank_capacity_gallons")
      .eq("id", user.assigned_vehicle_id)
      .single();
    vehicle = data;
  }

  if (!vehicle && user.company_id) {
    const { data } = await supabase
      .from("vehicles")
      .select("mpg_loaded, mpg_empty, fuel_type, cost_per_mile, tank_capacity_gallons")
      .eq("company_id", user.company_id)
      .limit(1)
      .single();
    vehicle = data;
  }

  // Default vehicle stats if none found
  const vehicleInfo = vehicle || {
    mpg_loaded: 8,
    mpg_empty: 12,
    fuel_type: "diesel",
    cost_per_mile: 2.00,
    tank_capacity_gallons: 34,
  };

  // Get fuel prices for origin and destination states (and any route states)
  const routeStates = new Set<string>();
  if (load.origin_state) routeStates.add(load.origin_state);
  if (load.dest_state) routeStates.add(load.dest_state);

  const { data: fuelPrices } = await supabase
    .from("fuel_prices")
    .select("state, price_per_gallon")
    .eq("fuel_type", vehicleInfo.fuel_type || "diesel")
    .in("state", Array.from(routeStates));

  const result = calculateProfitability(
    load.rate_offered,
    load.distance_miles || 0,
    vehicleInfo,
    fuelPrices || []
  );

  return NextResponse.json({
    load_id: load.id,
    reference_number: load.reference_number,
    origin: `${load.origin_city}, ${load.origin_state}`,
    destination: `${load.dest_city}, ${load.dest_state}`,
    ...result,
  });
}
