import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/route?load_id=xxx&origin_lat=...&origin_lng=...&dest_lat=...&dest_lng=...
//
// Uses the Google Maps Routes API (v2) — the modern replacement for the legacy
// Directions API. Results are cached in the loads table so the Google API is
// called at most ONCE per load.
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

  // Cast to a local type because the Supabase-generated types predate the
  // route cache columns added in migration 004.
  const { data: rawLoad, error: loadErr } = await supabase
    .from("loads")
    .select(
      "id, origin_lat, origin_lng, dest_lat, dest_lng, distance_miles, " +
      "route_polyline, route_distance_meters, route_duration_seconds, route_via, route_cached_at"
    )
    .eq("id", loadId)
    .single();

  if (loadErr || !rawLoad) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  const load = rawLoad as unknown as LoadRow;

  // ── Return cached result if fresh (30-day TTL) ──────────────────────────
  if (load.route_polyline && load.route_cached_at) {
    const cachedAt = new Date(load.route_cached_at as string);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (cachedAt > thirtyDaysAgo) {
      return NextResponse.json({
        polyline: load.route_polyline,
        distance_meters: load.route_distance_meters,
        duration_seconds: load.route_duration_seconds,
        via: load.route_via ? (JSON.parse(load.route_via as string) as string[]) : [],
        cached: true,
      });
    }
  }

  // ── Resolve coordinates ─────────────────────────────────────────────────
  const originLat = (load.origin_lat as number | null) ?? parseFloat(searchParams.get("origin_lat") ?? "");
  const originLng = (load.origin_lng as number | null) ?? parseFloat(searchParams.get("origin_lng") ?? "");
  const destLat   = (load.dest_lat   as number | null) ?? parseFloat(searchParams.get("dest_lat")   ?? "");
  const destLng   = (load.dest_lng   as number | null) ?? parseFloat(searchParams.get("dest_lng")   ?? "");

  if (!originLat || !originLng || !destLat || !destLng ||
      isNaN(originLat) || isNaN(originLng) || isNaN(destLat) || isNaN(destLng)) {
    return NextResponse.json(
      { error: "Load is missing coordinates — geocode first" },
      { status: 422 }
    );
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_MAPS_API_KEY is not configured" },
      { status: 503 }
    );
  }

  // ── Call Google Maps Routes API (v2) ────────────────────────────────────
  // This is the current API — the Directions API is the legacy one.
  // Enable "Routes API" in Google Cloud Console (not "Directions API").
  let googleRes: Response;
  try {
    googleRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        // Only request the fields we actually use — keeps cost at the base tier
        "X-Goog-FieldMask": [
          "routes.distanceMeters",
          "routes.duration",
          "routes.polyline.encodedPolyline",
          "routes.legs.steps.navigationInstruction",
        ].join(","),
      },
      body: JSON.stringify({
        origin: {
          location: { latLng: { latitude: originLat, longitude: originLng } },
        },
        destination: {
          location: { latLng: { latitude: destLat, longitude: destLng } },
        },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE",
        computeAlternativeRoutes: false,
        routeModifiers: { avoidFerries: true },
        languageCode: "en-US",
        units: "IMPERIAL",
      }),
    });
  } catch (err) {
    console.error("Routes API fetch error:", err);
    return NextResponse.json({ error: "Failed to reach routing API" }, { status: 502 });
  }

  const googleData = (await googleRes.json()) as RoutesApiResponse;

  if (!googleRes.ok || !googleData.routes?.length) {
    console.error("Routes API error:", JSON.stringify(googleData));
    return NextResponse.json(
      { error: googleData.error?.message ?? "No route found", detail: googleData.error },
      { status: 422 }
    );
  }

  const route = googleData.routes[0];
  const polyline = route.polyline.encodedPolyline;
  const distanceMeters = route.distanceMeters;
  // Routes API returns duration as a string like "41200s"
  const durationSeconds = parseInt(route.duration.replace("s", ""), 10);

  // Extract up to 5 major highway names from step instructions
  const via = extractHighways(route.legs.flatMap((l) => l.steps)).slice(0, 5);

  // ── Cache in Supabase ───────────────────────────────────────────────────
  const distanceMiles = Math.round(distanceMeters / 1609.34);
  await supabase
    .from("loads")
    .update({
      route_polyline: polyline,
      route_distance_meters: distanceMeters,
      route_duration_seconds: durationSeconds,
      route_via: JSON.stringify(via),
      route_cached_at: new Date().toISOString(),
      ...(load.distance_miles == null ? { distance_miles: distanceMiles } : {}),
      ...(load.origin_lat == null ? { origin_lat: originLat, origin_lng: originLng } : {}),
      ...(load.dest_lat   == null ? { dest_lat: destLat, dest_lng: destLng } : {}),
    })
    .eq("id", loadId);

  return NextResponse.json({
    polyline,
    distance_meters: distanceMeters,
    duration_seconds: durationSeconds,
    via,
    cached: false,
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractHighways(steps: RoutesStep[]): string[] {
  const seen = new Set<string>();
  const pattern =
    /\b(I-\d+[A-Z]?|US-\d+|US \d+|SR-\d+|HWY[ -]\d+|HIGHWAY[ -]\d+|STATE ROUTE \d+)\b/gi;

  for (const step of steps) {
    const text = step.navigationInstruction?.instructions ?? "";
    const matches = text.match(pattern);
    if (matches) {
      for (const m of matches) {
        seen.add(m.replace(/\s+/g, "-").toUpperCase());
      }
    }
  }

  return Array.from(seen);
}

// ── Local DB type (columns added in migration 004, not yet in generated types) ─

interface LoadRow {
  id: string;
  origin_lat: number | null;
  origin_lng: number | null;
  dest_lat: number | null;
  dest_lng: number | null;
  distance_miles: number | null;
  route_polyline: string | null;
  route_distance_meters: number | null;
  route_duration_seconds: number | null;
  route_via: string | null;
  route_cached_at: string | null;
}

// ── Routes API types ──────────────────────────────────────────────────────────

interface RoutesStep {
  navigationInstruction?: { instructions: string };
}

interface RoutesApiResponse {
  routes?: Array<{
    distanceMeters: number;
    duration: string;           // e.g. "41200s"
    polyline: { encodedPolyline: string };
    legs: Array<{ steps: RoutesStep[] }>;
  }>;
  error?: { message: string; code: number };
}
