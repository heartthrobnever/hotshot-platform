"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import LoadCard from "@/components/loads/load-card";
import type { LoadEstimate } from "@/components/loads/load-card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/badge";
import { LOAD_STATUS_LABELS, LOAD_STATUS_COLORS } from "@/lib/constants";
import type { Load } from "@/types/database";
import type { MapPoint } from "@/components/maps/route-map";

// Leaflet touches `window`, so the map component must be client-only.
const RouteMap = dynamic(() => import("@/components/maps/route-map"), {
  ssr: false,
  loading: () => (
    <div className="bg-gray-50 dark:bg-purple-950 border border-gray-200 dark:border-purple-800 rounded-xl flex items-center justify-center h-[360px]">
      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
    </div>
  ),
});

// ── Vehicle type definitions ──────────────────────────────────────────────────
// Speed multipliers are applied to the Google-calculated drive time to
// approximate how each rig class differs from a standard passenger car routing.
// Hotshot rigs are typically limited to 65–70 mph vs the 70–75 mph assumed by
// Google Maps, and heavier rigs are slower on grades and in traffic.
const VEHICLE_TYPES = [
  {
    id: "pickup",
    label: "Pickup / 1-Ton",
    shortLabel: "Pickup",
    mult: 1.05,
    mpg: 10,
    desc: "Class 1–2, up to 10,000 lb GVWR",
  },
  {
    id: "sprinter",
    label: "Sprinter Van",
    shortLabel: "Sprinter",
    mult: 1.03,
    mpg: 16,
    desc: "Cargo van, up to 11,030 lb GVWR",
  },
  {
    id: "flatbed",
    label: "Flatbed",
    shortLabel: "Flatbed",
    mult: 1.10,
    mpg: 8,
    desc: "Class 3–4, flatbed trailer",
  },
  {
    id: "gooseneck",
    label: "Gooseneck",
    shortLabel: "Gooseneck",
    mult: 1.12,
    mpg: 8,
    desc: "Class 5–6, gooseneck trailer",
  },
  {
    id: "box_truck",
    label: "Box Truck",
    shortLabel: "Box Truck",
    mult: 1.13,
    mpg: 8,
    desc: "Class 5–6, up to 26,000 lb GVWR",
  },
  {
    id: "lowboy",
    label: "Lowboy",
    shortLabel: "Lowboy",
    mult: 1.25,
    mpg: 6,
    desc: "Class 7–8, heavy/oversized loads",
  },
] as const;

type VehicleTypeId = (typeof VEHICLE_TYPES)[number]["id"];

interface RouteData {
  polyline: string;
  distance_meters: number;
  duration_seconds: number;
  via: string[];
  cached: boolean;
}

interface Driver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr`;
  return `${h} hr ${m} min`;
}

// ── Page component ────────────────────────────────────────────────────────────

export default function LoadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [load, setLoad] = useState<Load | null>(null);
  const [loading, setLoading] = useState(true);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [driverSearchQuery, setDriverSearchQuery] = useState("");
  const [driverSearchResults, setDriverSearchResults] = useState<Driver[]>([]);
  const [driverSearchLoading, setDriverSearchLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [estimate, setEstimate] = useState<LoadEstimate | null>(null);
  const [originPoint, setOriginPoint] = useState<MapPoint | null>(null);
  const [destPoint, setDestPoint] = useState<MapPoint | null>(null);
  const [routeData, setRouteData] = useState<RouteData | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleTypeId>("flatbed");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user || !id) return;

    const fetchLoad = async () => {
      setLoading(true);
      try {
        const data = (await apiClient.getLoad(id)) as Load;
        setLoad(data);

        if (user.role === "dispatcher" && data.distance_miles) {
          try {
            const est = await apiClient.getLoadEstimate(id);
            setEstimate(est);
          } catch {
            // Estimate not critical
          }
        }

        if (user.role === "dispatcher" && data.status === "claimed") {
          try {
            const driverList = (await apiClient.getDrivers()) as Driver[];
            setDrivers(driverList);
          } catch {
            // Drivers fetch failed
          }
        }
      } catch {
        setError("Failed to load details");
      } finally {
        setLoading(false);
      }
    };

    fetchLoad();
  }, [user, id]);

  // Resolve coordinates for the map via saved lat/lng or Nominatim geocoding.
  useEffect(() => {
    if (!load) return;

    let cancelled = false;

    const resolveEndpoint = async (
      lat: number | null,
      lng: number | null,
      label: string,
      sublabel: string,
      geocodeQuery: string
    ): Promise<MapPoint | null> => {
      if (typeof lat === "number" && typeof lng === "number") {
        return { lat, lng, label, sublabel };
      }
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(geocodeQuery)}`);
        if (!res.ok) return null;
        const data = (await res.json()) as { lat: number; lng: number };
        return { lat: data.lat, lng: data.lng, label, sublabel };
      } catch {
        return null;
      }
    };

    const buildPoints = async () => {
      const originLabel = `${load.origin_city}, ${load.origin_state}`;
      const destLabel = `${load.dest_city}, ${load.dest_state}`;

      const [o, d] = await Promise.all([
        resolveEndpoint(
          load.origin_lat,
          load.origin_lng,
          "Pickup",
          `${load.origin_address || ""} ${originLabel}`.trim(),
          `${load.origin_address || ""}, ${originLabel}`
        ),
        resolveEndpoint(
          load.dest_lat,
          load.dest_lng,
          "Delivery",
          `${load.dest_address || ""} ${destLabel}`.trim(),
          `${load.dest_address || ""}, ${destLabel}`
        ),
      ]);

      if (cancelled) return;
      setOriginPoint(o);
      setDestPoint(d);
    };

    buildPoints();

    return () => {
      cancelled = true;
    };
  }, [load]);

  // Fetch Google route data once we have coordinates.
  useEffect(() => {
    if (!load || !originPoint || !destPoint) return;

    let cancelled = false;

    const fetchRoute = async () => {
      setRouteLoading(true);
      try {
        const data = await apiClient.getRoute(load.id, {
          originLat: originPoint.lat,
          originLng: originPoint.lng,
          destLat:   destPoint.lat,
          destLng:   destPoint.lng,
        });
        if (!cancelled) setRouteData(data);
      } catch {
        // Route data is non-critical — map will fall back to straight line
      } finally {
        if (!cancelled) setRouteLoading(false);
      }
    };

    fetchRoute();

    return () => {
      cancelled = true;
    };
  }, [load, originPoint, destPoint]);

  // Debounced search for independent drivers
  useEffect(() => {
    if (driverSearchQuery.trim().length < 2) {
      setDriverSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setDriverSearchLoading(true);
      try {
        const results = (await apiClient.searchIndependentDrivers(driverSearchQuery.trim())) as Driver[];
        setDriverSearchResults(results);
      } catch {
        setDriverSearchResults([]);
      } finally {
        setDriverSearchLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [driverSearchQuery]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const handleAssign = async () => {
    if (!selectedDriver || !load) return;
    setAssigning(true);
    setError("");
    try {
      await apiClient.assignDriver(load.id, selectedDriver);
      setSuccess("Driver assigned successfully!");
      const updated = (await apiClient.getLoad(load.id)) as Load;
      setLoad(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign driver");
    } finally {
      setAssigning(false);
    }
  };

  const handleAccept = async () => {
    if (!load) return;
    setActionLoading(true);
    setError("");
    try {
      await apiClient.acceptLoad(load.id);
      setSuccess("Load accepted!");
      const updated = (await apiClient.getLoad(load.id)) as Load;
      setLoad(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept load");
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!load) return;
    setActionLoading(true);
    setError("");
    try {
      await apiClient.updateLoadStatus({ load_id: load.id, status: newStatus });
      setSuccess(`Status updated to ${newStatus.replace("_", " ")}`);
      const updated = (await apiClient.getLoad(load.id)) as Load;
      setLoad(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setActionLoading(false);
    }
  };

  // ── Derived route values for the selected vehicle type ───────────────────────

  const activeVehicle = VEHICLE_TYPES.find((v) => v.id === selectedVehicle)!;
  const adjustedDuration =
    routeData ? Math.round(routeData.duration_seconds * activeVehicle.mult) : null;
  const distanceMiles = routeData
    ? Math.round(routeData.distance_meters / 1609.34)
    : load?.distance_miles ?? null;
  const fuelStops =
    distanceMiles != null
      ? Math.max(0, Math.ceil(distanceMiles / (activeVehicle.mpg * 34)) - 1)
      : null;

  // ── Render ──────────────────────────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!load) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <p className="text-red-500">{error || "Load not found"}</p>
        <Button variant="ghost" onClick={() => router.back()} className="mt-4">
          Go Back
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <button
            onClick={() => router.back()}
            className="text-sm text-gray-500 dark:text-purple-400 hover:text-gray-700 dark:hover:text-purple-300 mb-2 flex items-center gap-1"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">
            Load {load.reference_number}
          </h1>
        </div>
        <Badge className={`${LOAD_STATUS_COLORS[load.status]} text-sm px-3 py-1`}>
          {LOAD_STATUS_LABELS[load.status]}
        </Badge>
      </div>

      {/* Load Card with estimate */}
      <LoadCard load={load} estimate={estimate} />

      {/* ── Route Map ─────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        {/* Map header */}
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 dark:text-purple-100">Route Map</h2>
          <span className="text-xs text-gray-400 dark:text-purple-500">
            {routeData
              ? routeData.cached
                ? "Route · Google Maps (cached)"
                : "Route · Google Maps"
              : routeLoading
              ? "Calculating route…"
              : "Map · OpenStreetMap"}
          </span>
        </div>

        {/* Vehicle type toggle */}
        <div className="flex flex-wrap gap-1.5">
          {VEHICLE_TYPES.map((v) => (
            <button
              key={v.id}
              onClick={() => setSelectedVehicle(v.id)}
              title={v.desc}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                selectedVehicle === v.id
                  ? "bg-blue-600 border-blue-600 text-white dark:bg-purple-600 dark:border-purple-600"
                  : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 dark:bg-purple-900 dark:border-purple-700 dark:text-purple-300 dark:hover:border-purple-500"
              }`}
            >
              {v.shortLabel}
            </button>
          ))}
        </div>

        {/* Route info strip */}
        {(routeData || distanceMiles != null) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Distance */}
            <div className="bg-white dark:bg-purple-900 rounded-lg border border-gray-200 dark:border-purple-800 px-4 py-3">
              <p className="text-xs text-gray-500 dark:text-purple-400">Road Distance</p>
              <p className="text-lg font-bold text-gray-900 dark:text-purple-100">
                {distanceMiles != null ? `${distanceMiles.toLocaleString()} mi` : "—"}
              </p>
            </div>

            {/* Drive time */}
            <div className="bg-white dark:bg-purple-900 rounded-lg border border-gray-200 dark:border-purple-800 px-4 py-3">
              <p className="text-xs text-gray-500 dark:text-purple-400">
                Est. Drive Time
                <span className="ml-1 text-blue-500 dark:text-purple-400">
                  ({activeVehicle.shortLabel})
                </span>
              </p>
              <p className="text-lg font-bold text-gray-900 dark:text-purple-100">
                {adjustedDuration != null ? fmtDuration(adjustedDuration) : "—"}
              </p>
            </div>

            {/* Fuel stops */}
            <div className="bg-white dark:bg-purple-900 rounded-lg border border-gray-200 dark:border-purple-800 px-4 py-3">
              <p className="text-xs text-gray-500 dark:text-purple-400">Fuel Stops</p>
              <p className="text-lg font-bold text-gray-900 dark:text-purple-100">
                {fuelStops != null ? (fuelStops === 0 ? "None" : fuelStops) : "—"}
              </p>
              {activeVehicle.mpg && (
                <p className="text-xs text-gray-400 dark:text-purple-500 mt-0.5">
                  ~{activeVehicle.mpg} MPG
                </p>
              )}
            </div>

            {/* Via */}
            <div className="bg-white dark:bg-purple-900 rounded-lg border border-gray-200 dark:border-purple-800 px-4 py-3">
              <p className="text-xs text-gray-500 dark:text-purple-400">Via</p>
              {routeData && routeData.via.length > 0 ? (
                <p className="text-sm font-medium text-gray-900 dark:text-purple-100 leading-snug mt-0.5">
                  {routeData.via.join(" · ")}
                </p>
              ) : (
                <p className="text-sm text-gray-400 dark:text-purple-500">—</p>
              )}
            </div>
          </div>
        )}

        {/* Rate-per-mile quick reference */}
        {load.rate_offered && distanceMiles ? (
          <p className="text-xs text-gray-500 dark:text-purple-400">
            Rate per mile:{" "}
            <span className="font-semibold text-gray-700 dark:text-purple-300">
              ${(load.rate_offered / distanceMiles).toFixed(2)}/mi
            </span>{" "}
            · Total offered:{" "}
            <span className="font-semibold text-gray-700 dark:text-purple-300">
              ${load.rate_offered.toLocaleString()}
            </span>
          </p>
        ) : null}

        <RouteMap
          origin={originPoint}
          destination={destPoint}
          routePolyline={routeData?.polyline}
          height={360}
        />

        {/* Legend */}
        <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-purple-400">
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-full bg-green-600 border border-white" />
            Pickup
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-full bg-red-600 border border-white" />
            Delivery
          </span>
          {!routeData && !routeLoading && (
            <span className="text-amber-500 dark:text-amber-400">
              ⚠ Road routing unavailable — check /api/route for details
            </span>
          )}
        </div>
      </div>

      {/* Extra Details */}
      <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-6 space-y-4">
        <h2 className="font-semibold text-gray-900 dark:text-purple-100">Details</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
          {load.commodity_type && (
            <div>
              <p className="text-gray-500 dark:text-purple-400">Commodity</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">
                {load.commodity_type}
              </p>
            </div>
          )}
          {load.piece_count && (
            <div>
              <p className="text-gray-500 dark:text-purple-400">Pieces</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">{load.piece_count}</p>
            </div>
          )}
          {load.description && (
            <div className="col-span-2 sm:col-span-3">
              <p className="text-gray-500 dark:text-purple-400">Description</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">{load.description}</p>
            </div>
          )}
          <div className="flex gap-4">
            {load.requires_tarping && (
              <span className="text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 px-2 py-1 rounded-full">
                Tarping Required
              </span>
            )}
            {load.requires_chains && (
              <span className="text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 px-2 py-1 rounded-full">
                Chains Required
              </span>
            )}
            {load.hazmat && (
              <span className="text-xs bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 px-2 py-1 rounded-full">
                HAZMAT
              </span>
            )}
          </div>
        </div>
        {load.special_instructions && (
          <div>
            <p className="text-sm text-gray-500 dark:text-purple-400">Special Instructions</p>
            <p className="text-sm font-medium text-gray-900 dark:text-purple-100 mt-1">
              {load.special_instructions}
            </p>
          </div>
        )}
      </div>

      {/* Assign Driver Section - only for dispatchers with claimed loads */}
      {user?.role === "dispatcher" && load.status === "claimed" && (
        <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-6 space-y-4">
          <h2 className="font-semibold text-gray-900 dark:text-purple-100">Assign Driver</h2>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {success && <p className="text-sm text-green-600 dark:text-green-400">{success}</p>}

          {/* Company drivers */}
          {drivers.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-500 dark:text-purple-400 uppercase tracking-wide">
                Your Company Drivers
              </p>
              <div className="grid gap-2">
                {drivers.map((driver) => (
                  <label
                    key={driver.id}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedDriver === driver.id
                        ? "border-blue-500 bg-blue-50 dark:border-purple-500 dark:bg-purple-800"
                        : "border-gray-200 hover:border-gray-300 dark:border-purple-700 dark:hover:border-purple-600"
                    }`}
                  >
                    <input
                      type="radio"
                      name="driver"
                      value={driver.id}
                      checked={selectedDriver === driver.id}
                      onChange={() => setSelectedDriver(driver.id)}
                      className="text-blue-600 dark:text-purple-500"
                    />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900 dark:text-purple-100">
                        {driver.first_name} {driver.last_name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-purple-400">
                        {driver.email}
                        {driver.phone ? ` · ${driver.phone}` : ""}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {drivers.length === 0 && (
            <p className="text-sm text-gray-500 dark:text-purple-400">
              No drivers in your company. Add drivers from the Fleet page, or search for an independent driver below.
            </p>
          )}

          {/* Independent driver search */}
          <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-purple-800">
            <p className="text-xs font-medium text-gray-500 dark:text-purple-400 uppercase tracking-wide">
              Search Independent Drivers
            </p>
            <input
              type="text"
              placeholder="Type a name to search..."
              value={driverSearchQuery}
              onChange={(e) => {
                setDriverSearchQuery(e.target.value);
                // Clear selection if it was from search results
                if (selectedDriver && driverSearchResults.some((d) => d.id === selectedDriver)) {
                  setSelectedDriver("");
                }
              }}
              className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-purple-700 rounded-lg bg-white dark:bg-purple-950 text-gray-900 dark:text-purple-100 placeholder-gray-400 dark:placeholder-purple-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-purple-500"
            />
            {driverSearchLoading && (
              <p className="text-xs text-gray-400 dark:text-purple-500">Searching...</p>
            )}
            {!driverSearchLoading && driverSearchQuery.trim().length >= 2 && driverSearchResults.length === 0 && (
              <p className="text-xs text-gray-400 dark:text-purple-500">No independent drivers found.</p>
            )}
            {driverSearchResults.length > 0 && (
              <div className="grid gap-2">
                {driverSearchResults.map((driver) => (
                  <label
                    key={driver.id}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedDriver === driver.id
                        ? "border-blue-500 bg-blue-50 dark:border-purple-500 dark:bg-purple-800"
                        : "border-gray-200 hover:border-gray-300 dark:border-purple-700 dark:hover:border-purple-600"
                    }`}
                  >
                    <input
                      type="radio"
                      name="driver"
                      value={driver.id}
                      checked={selectedDriver === driver.id}
                      onChange={() => setSelectedDriver(driver.id)}
                      className="text-blue-600 dark:text-purple-500"
                    />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900 dark:text-purple-100">
                        {driver.first_name} {driver.last_name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-purple-400">
                        {driver.email}
                        {driver.phone ? ` · ${driver.phone}` : ""}
                        <span className="ml-1 text-gray-400 dark:text-purple-500">· Independent</span>
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <Button onClick={handleAssign} disabled={!selectedDriver} loading={assigning}>
            Assign Selected Driver
          </Button>
        </div>
      )}

      {/* Driver Actions */}
      {user?.role === "driver" && (
        <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-6 space-y-4">
          <h2 className="font-semibold text-gray-900 dark:text-purple-100">Driver Actions</h2>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {success && <p className="text-sm text-green-600 dark:text-green-400">{success}</p>}

          {load.status === "assigned" && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600 dark:text-purple-300">
                This load has been assigned to you. Accept it to confirm you&apos;ll handle it.
              </p>
              <Button onClick={handleAccept} loading={actionLoading}>
                Accept Load
              </Button>
            </div>
          )}

          {load.status === "accepted" && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600 dark:text-purple-300">
                Ready to pick up? Mark as picked up when you arrive at the origin.
              </p>
              <Button onClick={() => handleStatusUpdate("picked_up")} loading={actionLoading}>
                Mark Picked Up
              </Button>
            </div>
          )}

          {load.status === "picked_up" && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600 dark:text-purple-300">
                On the road? Mark as in transit.
              </p>
              <Button onClick={() => handleStatusUpdate("in_transit")} loading={actionLoading}>
                Mark In Transit
              </Button>
            </div>
          )}

          {load.status === "in_transit" && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600 dark:text-purple-300">
                Arrived at destination? Mark as delivered.
              </p>
              <Button onClick={() => handleStatusUpdate("delivered")} loading={actionLoading}>
                Mark Delivered
              </Button>
            </div>
          )}

          {load.status === "delivered" && (
            <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4">
              <p className="text-sm font-medium text-green-800 dark:text-green-200">
                Load delivered. Nice work!
              </p>
            </div>
          )}
        </div>
      )}

      {/* Dispatcher view - waiting on driver */}
      {user?.role === "dispatcher" && load.status === "assigned" && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-xl border border-yellow-200 dark:border-yellow-800 p-6">
          <h2 className="font-semibold text-yellow-800 dark:text-yellow-200">Awaiting Driver</h2>
          <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
            This load has been assigned and is waiting for the driver to accept.
          </p>
        </div>
      )}
    </div>
  );
}

