import { NextRequest, NextResponse } from "next/server";

// GET /api/geocode?q=...
// Proxies a free Nominatim geocoding request. No API key required.
// Nominatim usage policy:
//   - Max 1 request/sec (rate-limited at the source)
//   - Must send a valid User-Agent
//   - Attribution: OpenStreetMap contributors
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q");

  if (!query || query.trim().length === 0) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 });
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "1");
    url.searchParams.set("countrycodes", "us");

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "HotshotPlatform/1.0 (contact@hotshot.local)",
        "Accept-Language": "en",
      },
      // Cache 24h to stay well under the Nominatim rate limit.
      next: { revalidate: 60 * 60 * 24 },
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Geocoding failed" }, { status: 502 });
    }

    const data = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;

    if (!Array.isArray(data) || data.length === 0) {
      return NextResponse.json({ error: "No results" }, { status: 404 });
    }

    const first = data[0];
    return NextResponse.json({
      lat: parseFloat(first.lat),
      lng: parseFloat(first.lon),
      display_name: first.display_name,
    });
  } catch (err) {
    console.error("Geocode error:", err);
    return NextResponse.json({ error: "Geocoding error" }, { status: 500 });
  }
}
