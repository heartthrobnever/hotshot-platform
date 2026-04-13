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
import type { MapPoint, RouteInfo } from "@/components/maps/route-map";

// Leaflet touches `window`, so the map component must be client-only.
const RouteMap = dynamic(() => import("@/components/maps/route-map"), {
  ssr: false,
  loading: () => (
    <div className="bg-gray-50 dark:bg-purple-950 border border-gray-200 dark:border-purple-800 rounded-xl flex items-center justify-center h-[360px]">
      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
    </div>
  ),
});

interface Driver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  company_id?: string | null;
  is_independent?: boolean;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export default function LoadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [load, setLoad] = useState<Load | null>(null);
  const [loading, setLoading] = useState(true);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [estimate, setEstimate] = useState<LoadEstimate | null>(null);
  const [originPoint, setOriginPoint] = useState<MapPoint | null>(null);
  const [destPoint, setDestPoint] = useState<MapPoint | null>(null);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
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
        const data = await apiClient.getLoad(id) as Load;
        setLoad(data);

        // Fetch estimate if dispatcher
        if (user.role === "dispatcher" && data.distance_miles) {
          try {
            const est = await apiClient.getLoadEstimate(id);
            setEstimate(est);
          } catch {
            // Estimate not critical
          }
        }

        // Fetch drivers if dispatcher and load is claimed. Include
        // independent drivers so dispatchers can broker to owner-operators.
        if (user.role === "dispatcher" && data.status === "claimed") {
          try {
            const driverList = (await apiClient.getDrivers({
              include_independent: true,
            })) as Driver[];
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

  // Resolve origin/destination coordinates for the map. Uses the saved
  // lat/lng when present, otherwise geocodes the address via the free
  // Nominatim proxy.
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

  // Once both endpoints are resolved, fetch the real driving route along
  // roads from our OSRM proxy so the map can draw the exact polyline.
  useEffect(() => {
    if (!originPoint || !destPoint) {
      setRouteInfo(null);
      return;
    }

    let cancelled = false;
    setRouteLoading(true);

    const fetchRoute = async () => {
      try {
        const from = `${originPoint.lng},${originPoint.lat}`;
        const to = `${destPoint.lng},${destPoint.lat}`;
        const res = await fetch(`/api/route?from=${from}&to=${to}`);
        if (!res.ok) {
          if (!cancelled) setRouteInfo(null);
          return;
        }
        const data = (await res.json()) as RouteInfo;
        if (!cancelled) setRouteInfo(data);
      } catch {
        if (!cancelled) setRouteInfo(null);
      } finally {
        if (!cancelled) setRouteLoading(false);
      }
    };

    fetchRoute();

    return () => {
      cancelled = true;
    };
  }, [originPoint, destPoint]);

  const handleAssign = async () => {
    if (!selectedDriver || !load) return;
    setAssigning(true);
    setError("");
    try {
      await apiClient.assignDriver(load.id, selectedDriver);
      setSuccess("Driver assigned successfully!");
      // Refresh load
      const updated = await apiClient.getLoad(load.id) as Load;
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
      const updated = await apiClient.getLoad(load.id) as Load;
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
      const updated = await apiClient.getLoad(load.id) as Load;
      setLoad(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setActionLoading(false);
    }
  };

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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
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

      {/* Route Map */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 dark:text-purple-100">Route Map</h2>
          <span className="text-xs text-gray-500 dark:text-purple-400">
            {routeLoading
              ? "Calculating route…"
              : routeInfo
                ? `${Math.round(routeInfo.distance_miles || 0).toLocaleString()} mi · ${formatDuration(routeInfo.duration_minutes || 0)} driving`
                : "Powered by OpenStreetMap"}
          </span>
        </div>
        <RouteMap
          origin={originPoint}
          destination={destPoint}
          route={routeInfo}
          height={360}
        />
        {routeInfo && (
          <p className="text-xs text-gray-500 dark:text-purple-400">
            Route calculated via OSRM driving profile. Map data &copy; OpenStreetMap contributors.
          </p>
        )}
      </div>

      {/* Extra Details */}
      <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-6 space-y-4">
        <h2 className="font-semibold text-gray-900 dark:text-purple-100">Details</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
          {load.commodity_type && (
            <div>
              <p className="text-gray-500 dark:text-purple-400">Commodity</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">{load.commodity_type}</p>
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
              <span className="text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 px-2 py-1 rounded-full">Tarping Required</span>
            )}
            {load.requires_chains && (
              <span className="text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 px-2 py-1 rounded-full">Chains Required</span>
            )}
            {load.hazmat && (
              <span className="text-xs bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 px-2 py-1 rounded-full">HAZMAT</span>
            )}
          </div>
        </div>
        {load.special_instructions && (
          <div>
            <p className="text-sm text-gray-500 dark:text-purple-400">Special Instructions</p>
            <p className="text-sm font-medium text-gray-900 dark:text-purple-100 mt-1">{load.special_instructions}</p>
          </div>
        )}
      </div>

      {/* Assign Driver Section - only for dispatchers with claimed loads */}
      {user?.role === "dispatcher" && load.status === "claimed" && (
        <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-6 space-y-4">
          <h2 className="font-semibold text-gray-900 dark:text-purple-100">Assign Driver</h2>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          )}
          {success && (
            <p className="text-sm text-green-600 dark:text-green-400">{success}</p>
          )}

          {drivers.length > 0 ? (
            <div className="space-y-4">
              {(() => {
                const companyDrivers = drivers.filter((d) => !d.is_independent);
                const independentDrivers = drivers.filter((d) => d.is_independent);

                const renderDriverRow = (driver: Driver) => (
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
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-gray-900 dark:text-purple-100">
                          {driver.first_name} {driver.last_name}
                        </p>
                        {driver.is_independent && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800 dark:bg-purple-800 dark:text-purple-200">
                            INDEPENDENT
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-purple-400">
                        {driver.email}{driver.phone ? ` · ${driver.phone}` : ""}
                      </p>
                    </div>
                  </label>
                );

                return (
                  <>
                    {companyDrivers.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-purple-400">
                          Company Drivers ({companyDrivers.length})
                        </p>
                        <div className="grid gap-2">{companyDrivers.map(renderDriverRow)}</div>
                      </div>
                    )}

                    {independentDrivers.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-purple-400">
                          Independent Drivers ({independentDrivers.length})
                        </p>
                        <p className="text-xs text-gray-500 dark:text-purple-400">
                          Owner-operators not on your payroll. Assigning brokers the load to them directly.
                        </p>
                        <div className="grid gap-2">{independentDrivers.map(renderDriverRow)}</div>
                      </div>
                    )}

                    <Button onClick={handleAssign} disabled={!selectedDriver} loading={assigning}>
                      Assign Selected Driver
                    </Button>
                  </>
                );
              })()}
            </div>
          ) : (
            <p className="text-sm text-gray-500 dark:text-purple-400">
              No drivers found. Add drivers to your company or wait for independent drivers to sign up.
            </p>
          )}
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
