"use client";

import { useEffect, useRef, useState } from "react";

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
}

export interface RouteInfo {
  // OSRM-style coordinates: [lng, lat] pairs along the drivable road route.
  coordinates: [number, number][];
  distance_miles?: number;
  duration_minutes?: number;
}

interface RouteMapProps {
  origin: MapPoint | null;
  destination: MapPoint | null;
  /**
   * Optional pre-fetched route geometry (e.g. from /api/route). When present,
   * the map draws the actual road-following polyline instead of a straight
   * dashed line between the two pins.
   */
  route?: RouteInfo | null;
  className?: string;
  height?: number;
}

/**
 * RouteMap renders a Leaflet map with origin and destination pins and,
 * when a route is supplied, draws the exact drivable polyline along
 * roads. Uses OpenStreetMap tiles — completely free, no API key.
 *
 * Leaflet depends on `window`, so it is imported dynamically inside useEffect
 * to keep this safe for the Next.js App Router.
 */
export default function RouteMap({
  origin,
  destination,
  route,
  className = "",
  height = 360,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      if (!containerRef.current) return;

      try {
        const L = (await import("leaflet")).default;
        // Leaflet's CSS is imported at the app root level so it's already loaded.

        if (cancelled || !containerRef.current) return;

        // Build the default pin icon. Next's bundler can't resolve Leaflet's
        // relative image URLs so we inline them from unpkg.
        const iconRetinaUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png";
        const iconUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png";
        const shadowUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png";

        const DefaultIcon = L.icon({
          iconRetinaUrl,
          iconUrl,
          shadowUrl,
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41],
        });

        // Clean up any previous instance (dev HMR safety).
        if (mapRef.current) {
          (mapRef.current as { remove: () => void }).remove();
          mapRef.current = null;
        }

        const points = [origin, destination].filter(Boolean) as MapPoint[];
        if (points.length === 0) {
          setError("No coordinates available for this route.");
          return;
        }

        const map = L.map(containerRef.current, {
          zoomControl: true,
          scrollWheelZoom: false,
        });
        mapRef.current = map;

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }).addTo(map);

        for (const p of points) {
          const marker = L.marker([p.lat, p.lng], { icon: DefaultIcon }).addTo(map);
          marker.bindPopup(
            `<strong>${escapeHtml(p.label)}</strong>${
              p.sublabel ? `<br/><span>${escapeHtml(p.sublabel)}</span>` : ""
            }`
          );
        }

        if (origin && destination) {
          if (route && route.coordinates && route.coordinates.length > 1) {
            // Draw the exact driving polyline. OSRM returns [lng, lat];
            // Leaflet wants [lat, lng].
            const latLngs = route.coordinates.map(
              ([lng, lat]) => [lat, lng] as [number, number]
            );

            // Soft casing beneath the main line for contrast on any map style.
            L.polyline(latLngs, {
              color: "#ffffff",
              weight: 7,
              opacity: 0.9,
            }).addTo(map);

            L.polyline(latLngs, {
              color: "#2563eb",
              weight: 5,
              opacity: 0.95,
              lineCap: "round",
              lineJoin: "round",
            }).addTo(map);

            map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40] });
          } else {
            // Fallback: straight dashed line if the routing service is
            // unavailable or hasn't resolved yet.
            L.polyline(
              [
                [origin.lat, origin.lng],
                [destination.lat, destination.lng],
              ],
              { color: "#2563eb", weight: 3, opacity: 0.75, dashArray: "6 8" }
            ).addTo(map);

            map.fitBounds(
              L.latLngBounds([
                [origin.lat, origin.lng],
                [destination.lat, destination.lng],
              ]),
              { padding: [40, 40] }
            );
          }
        } else {
          map.setView([points[0].lat, points[0].lng], 9);
        }
      } catch (err) {
        console.error("Map init error:", err);
        setError("Failed to load map.");
      }
    };

    init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }
    };
  }, [origin, destination, route]);

  if (error) {
    return (
      <div
        className={`bg-gray-50 dark:bg-purple-950 border border-gray-200 dark:border-purple-800 rounded-xl flex items-center justify-center ${className}`}
        style={{ height }}
      >
        <p className="text-sm text-gray-500 dark:text-purple-400">{error}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-xl overflow-hidden border border-gray-200 dark:border-purple-800 ${className}`}
      style={{ height }}
    />
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
