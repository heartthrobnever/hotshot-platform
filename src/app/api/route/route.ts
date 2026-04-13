import { NextRequest, NextResponse } from "next/server";

// GET /api/route?from=lng,lat&to=lng,lat
// Returns a real driving route between two points using OSRM's free public
// routing server. No API key required.
//
// The response is a GeoJSON LineString of coordinates plus summary metrics
// (distance in meters, duration in seconds). Falls back to an error response
// if the upstream routing service fails.
//
// Note: OSRM's public demo uses a car profile. For production truck routing
// with weight/height/HAZMAT restrictions, swap the base URL for an
// OpenRouteService HGV profile (requires a free API key) or a self-hosted
// OSRM instance built with a truck profile.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from || !to) {
    return NextResponse.json(
      { error: "Missing from/to parameters (expected 'lng,lat')" },
      { status: 400 }
    );
  }

  const fromMatch = from.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
  const toMatch = to.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
  if (!fromMatch || !toMatch) {
    return NextResponse.json(
      { error: "Invalid coordinate format, expected 'lng,lat'" },
      { status: 400 }
    );
  }

  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${from};${to}?overview=full&geometries=geojson&steps=false`;

  try {
    const res = await fetch(osrmUrl, {
      headers: { "User-Agent": "HotshotPlatform/1.0" },
      // Cache identical routes for 24h to avoid hammering the free OSRM demo.
      next: { revalidate: 60 * 60 * 24 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Routing service failed", status: res.status },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      code: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { type: "LineString"; coordinates: [number, number][] };
      }>;
    };

    if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
      return NextResponse.json({ error: "No route found" }, { status: 404 });
    }

    const route = data.routes[0];
    return NextResponse.json({
      distance_meters: route.distance,
      duration_seconds: route.duration,
      distance_miles: route.distance / 1609.344,
      duration_minutes: route.duration / 60,
      // [lng, lat] pairs from OSRM
      coordinates: route.geometry.coordinates,
    });
  } catch (err) {
    console.error("Route proxy error:", err);
    return NextResponse.json({ error: "Routing error" }, { status: 500 });
  }
}
