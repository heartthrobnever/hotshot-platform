import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve } from "path";
import { randomUUID } from "crypto";
import { hash } from "bcryptjs";

// Load .env.local
try {
  const envPath = resolve(process.cwd(), ".env.local");
  const envFile = readFileSync(envPath, "utf-8");
  for (const line of envFile.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
} catch { /* rely on env */ }

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function seed() {
  console.log("Seeding database with mock data...\n");

  const password = await hash("password123", 10);

  // --- Companies ---
  const shipperCompanyId = randomUUID();
  const truckingCompanyId = randomUUID();

  const { error: compErr } = await supabase.from("companies").insert([
    {
      id: shipperCompanyId,
      name: "Anderson Freight Co.",
      company_type: "shipper",
      email: "dispatch@andersonfreight.com",
      phone: "512-555-0100",
      address: "1200 Commerce St",
      city: "Dallas",
      state: "TX",
      zip_code: "75201",
      mc_number: "MC-987654",
      dot_number: "3456789",
      is_verified: true,
    },
    {
      id: truckingCompanyId,
      name: "Lone Star Hauling",
      company_type: "trucking",
      email: "ops@lonestarhauling.com",
      phone: "713-555-0200",
      address: "800 Industrial Blvd",
      city: "Houston",
      state: "TX",
      zip_code: "77001",
      mc_number: "MC-123456",
      dot_number: "1234567",
      is_verified: true,
    },
  ]);
  if (compErr) { console.error("Companies:", compErr.message); return; }
  console.log("  Created 2 companies");

  // --- Users ---
  const shipperId = randomUUID();
  const dispatcherId = randomUUID();
  const driver1Id = randomUUID();
  const driver2Id = randomUUID();

  const { error: userErr } = await supabase.from("users").insert([
    {
      id: shipperId,
      email: "shipper@test.com",
      hashed_password: password,
      first_name: "Jaylen",
      last_name: "Anderson",
      phone: "512-555-0101",
      role: "shipper",
      company_id: shipperCompanyId,
      is_verified: true,
    },
    {
      id: dispatcherId,
      email: "dispatcher@test.com",
      hashed_password: password,
      first_name: "Maria",
      last_name: "Garcia",
      phone: "713-555-0201",
      role: "dispatcher",
      company_id: truckingCompanyId,
      is_verified: true,
    },
    {
      id: driver1Id,
      email: "driver1@test.com",
      hashed_password: password,
      first_name: "Marcus",
      last_name: "Johnson",
      phone: "214-555-0301",
      role: "driver",
      company_id: truckingCompanyId,
      is_verified: true,
    },
    {
      id: driver2Id,
      email: "driver2@test.com",
      hashed_password: password,
      first_name: "Tyler",
      last_name: "Smith",
      phone: "817-555-0401",
      role: "driver",
      company_id: truckingCompanyId,
      is_verified: true,
    },
  ]);
  if (userErr) { console.error("Users:", userErr.message); return; }
  console.log("  Created 4 users (shipper, dispatcher, 2 drivers)");

  // --- Vehicles ---
  const vehicle1Id = randomUUID();
  const vehicle2Id = randomUUID();

  const { error: vehErr } = await supabase.from("vehicles").insert([
    {
      id: vehicle1Id,
      company_id: truckingCompanyId,
      name: "Big Red",
      make: "Ford",
      model: "F-350",
      year: 2022,
      truck_class: 3,
      max_payload_lbs: 7000,
      trailer_type: "flatbed",
      trailer_length_ft: 40,
      fuel_type: "diesel",
      mpg_loaded: 8,
      mpg_empty: 12,
      tank_capacity_gallons: 34,
      cost_per_mile: 2.10,
    },
    {
      id: vehicle2Id,
      company_id: truckingCompanyId,
      name: "Silver Bullet",
      make: "Ram",
      model: "3500",
      year: 2023,
      truck_class: 3,
      max_payload_lbs: 6500,
      trailer_type: "gooseneck",
      trailer_length_ft: 35,
      fuel_type: "diesel",
      mpg_loaded: 9,
      mpg_empty: 14,
      tank_capacity_gallons: 32,
      cost_per_mile: 1.85,
    },
  ]);
  if (vehErr) { console.error("Vehicles:", vehErr.message); return; }
  console.log("  Created 2 vehicles");

  // Assign vehicles to drivers
  await supabase.from("users").update({ assigned_vehicle_id: vehicle1Id }).eq("id", driver1Id);
  await supabase.from("users").update({ assigned_vehicle_id: vehicle2Id }).eq("id", driver2Id);

  // --- Fuel Prices (by state along common TX routes) ---
  const fuelPrices = [
    { state: "TX", fuel_type: "diesel", price_per_gallon: 3.45 },
    { state: "OK", fuel_type: "diesel", price_per_gallon: 3.38 },
    { state: "AR", fuel_type: "diesel", price_per_gallon: 3.42 },
    { state: "LA", fuel_type: "diesel", price_per_gallon: 3.51 },
    { state: "NM", fuel_type: "diesel", price_per_gallon: 3.65 },
    { state: "AZ", fuel_type: "diesel", price_per_gallon: 4.12 },
    { state: "CA", fuel_type: "diesel", price_per_gallon: 5.25 },
    { state: "CO", fuel_type: "diesel", price_per_gallon: 3.72 },
    { state: "KS", fuel_type: "diesel", price_per_gallon: 3.35 },
    { state: "MO", fuel_type: "diesel", price_per_gallon: 3.28 },
    { state: "TN", fuel_type: "diesel", price_per_gallon: 3.31 },
    { state: "GA", fuel_type: "diesel", price_per_gallon: 3.39 },
    { state: "FL", fuel_type: "diesel", price_per_gallon: 3.55 },
    { state: "AL", fuel_type: "diesel", price_per_gallon: 3.33 },
    { state: "MS", fuel_type: "diesel", price_per_gallon: 3.29 },
    { state: "IL", fuel_type: "diesel", price_per_gallon: 3.89 },
    { state: "IN", fuel_type: "diesel", price_per_gallon: 3.62 },
    { state: "OH", fuel_type: "diesel", price_per_gallon: 3.58 },
    { state: "PA", fuel_type: "diesel", price_per_gallon: 3.95 },
    { state: "NY", fuel_type: "diesel", price_per_gallon: 4.15 },
  ];

  const { error: fuelErr } = await supabase.from("fuel_prices").insert(
    fuelPrices.map((fp) => ({ ...fp, source: "seed" }))
  );
  if (fuelErr) { console.error("Fuel prices:", fuelErr.message); return; }
  console.log(`  Created ${fuelPrices.length} fuel prices`);

  // --- Loads (mix of statuses) ---
  const now = new Date();
  const day = (d: number) => new Date(now.getTime() + d * 86400000).toISOString();

  const loads = [
    {
      reference_number: "HS-SEED0001",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Texas Steel Works",
      origin_address: "1500 Industrial Pkwy",
      origin_city: "Dallas",
      origin_state: "TX",
      origin_zip: "75201",
      dest_company_name: "Gulf Coast Builders",
      dest_address: "900 Port Rd",
      dest_city: "Houston",
      dest_state: "TX",
      dest_zip: "77001",
      pickup_date: day(2),
      delivery_date: day(3),
      description: "Steel beams for commercial construction",
      weight_lbs: 5500,
      commodity_type: "Steel",
      trailer_type_required: "flatbed",
      requires_tarping: true,
      rate_offered: 850,
      distance_miles: 240,
      rate_per_mile: 3.54,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0002",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Anderson Freight Co.",
      origin_address: "1200 Commerce St",
      origin_city: "Dallas",
      origin_state: "TX",
      origin_zip: "75201",
      dest_company_name: "Southwest Distribution",
      dest_address: "4500 Central Ave",
      dest_city: "Phoenix",
      dest_state: "AZ",
      dest_zip: "85004",
      pickup_date: day(3),
      delivery_date: day(5),
      description: "Farm equipment - combine parts",
      weight_lbs: 4200,
      commodity_type: "Machinery",
      trailer_type_required: "flatbed",
      requires_chains: true,
      rate_offered: 2800,
      distance_miles: 1065,
      rate_per_mile: 2.63,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0003",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Bayou Lumber Co.",
      origin_address: "300 River Rd",
      origin_city: "Shreveport",
      origin_state: "LA",
      origin_zip: "71101",
      dest_company_name: "Midwest Homes",
      dest_address: "1200 Oak St",
      dest_city: "Memphis",
      dest_state: "TN",
      dest_zip: "38103",
      pickup_date: day(1),
      delivery_date: day(2),
      description: "Treated lumber - 2x4 and 4x4 bundles",
      weight_lbs: 6800,
      commodity_type: "Lumber",
      trailer_type_required: "flatbed",
      requires_tarping: true,
      rate_offered: 1100,
      distance_miles: 390,
      rate_per_mile: 2.82,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0004",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Texas Solar Inc",
      origin_address: "7800 Energy Dr",
      origin_city: "Austin",
      origin_state: "TX",
      origin_zip: "78701",
      dest_company_name: "Green Power Corp",
      dest_address: "200 Renewable Way",
      dest_city: "Denver",
      dest_state: "CO",
      dest_zip: "80202",
      pickup_date: day(4),
      delivery_date: day(6),
      description: "Solar panels - handle with care",
      weight_lbs: 3800,
      commodity_type: "Solar Equipment",
      trailer_type_required: "enclosed",
      rate_offered: 3200,
      distance_miles: 935,
      rate_per_mile: 3.42,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0005",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Oklahoma Pipe Supply",
      origin_address: "500 Pipeline Rd",
      origin_city: "Oklahoma City",
      origin_state: "OK",
      origin_zip: "73101",
      dest_company_name: "East Texas Oilfield",
      dest_address: "1000 Drill Rd",
      dest_city: "Tyler",
      dest_state: "TX",
      dest_zip: "75701",
      pickup_date: day(1),
      delivery_date: day(1),
      description: "12-inch steel pipe sections",
      weight_lbs: 7000,
      commodity_type: "Pipe",
      trailer_type_required: "flatbed",
      requires_chains: true,
      rate_offered: 650,
      distance_miles: 280,
      rate_per_mile: 2.32,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0006",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Anderson Freight Co.",
      origin_address: "1200 Commerce St",
      origin_city: "Dallas",
      origin_state: "TX",
      origin_zip: "75201",
      dest_company_name: "Southeast Auto Parts",
      dest_address: "450 Peachtree St",
      dest_city: "Atlanta",
      dest_state: "GA",
      dest_zip: "30301",
      pickup_date: day(3),
      delivery_date: day(5),
      description: "Auto parts - engines and transmissions",
      weight_lbs: 5000,
      commodity_type: "Auto Parts",
      trailer_type_required: "enclosed",
      rate_offered: 2400,
      distance_miles: 780,
      rate_per_mile: 3.08,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0007",
      shipper_company_id: shipperCompanyId,
      status: "posted",
      origin_company_name: "Hill Country Nursery",
      origin_address: "200 Garden Ln",
      origin_city: "San Antonio",
      origin_state: "TX",
      origin_zip: "78201",
      dest_company_name: "Florida Landscaping",
      dest_address: "800 Palm Dr",
      dest_city: "Jacksonville",
      dest_state: "FL",
      dest_zip: "32099",
      pickup_date: day(2),
      delivery_date: day(4),
      description: "Live plants and trees - temperature sensitive",
      weight_lbs: 3200,
      commodity_type: "Plants",
      trailer_type_required: "reefer",
      rate_offered: 3500,
      distance_miles: 1050,
      rate_per_mile: 3.33,
      posted_at: now.toISOString(),
    },
    {
      reference_number: "HS-SEED0008",
      shipper_company_id: shipperCompanyId,
      status: "draft",
      origin_address: "600 Warehouse Blvd",
      origin_city: "Fort Worth",
      origin_state: "TX",
      origin_zip: "76101",
      dest_address: "150 Market St",
      dest_city: "Kansas City",
      dest_state: "MO",
      dest_zip: "64101",
      pickup_date: day(7),
      description: "General freight - palletized goods",
      weight_lbs: 4500,
      commodity_type: "General",
      trailer_type_required: "enclosed",
      rate_offered: 1600,
      distance_miles: 540,
      rate_per_mile: 2.96,
    },
  ];

  const { error: loadErr } = await supabase.from("loads").insert(loads);
  if (loadErr) { console.error("Loads:", loadErr.message); return; }
  console.log(`  Created ${loads.length} loads (7 posted, 1 draft)`);

  // --- Profiles ---
  const { error: profErr } = await supabase.from("profiles").insert([
    { id: shipperId, first_name: "Jaylen", last_name: "Anderson", email: "shipper@test.com", role: "shipper" },
    { id: dispatcherId, first_name: "Maria", last_name: "Garcia", email: "dispatcher@test.com", role: "dispatcher" },
    { id: driver1Id, first_name: "Marcus", last_name: "Johnson", email: "driver1@test.com", role: "driver" },
    { id: driver2Id, first_name: "Tyler", last_name: "Smith", email: "driver2@test.com", role: "driver" },
  ]);
  if (profErr) { console.error("Profiles:", profErr.message); return; }
  console.log("  Created 4 profiles");

  console.log("\n  Seed complete! Login credentials (all use password: password123):");
  console.log("  ─────────────────────────────────────────────────");
  console.log("  Shipper:    shipper@test.com");
  console.log("  Dispatcher: dispatcher@test.com");
  console.log("  Driver 1:   driver1@test.com");
  console.log("  Driver 2:   driver2@test.com");
  console.log("");
}

seed();
