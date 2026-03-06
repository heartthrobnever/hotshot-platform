"use client";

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

interface Driver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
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
  const [estimate, setEstimate] = useState<LoadEstimate | null>(null);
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

        // Fetch drivers if dispatcher and load is claimed
        if (user.role === "dispatcher" && data.status === "claimed") {
          try {
            const driverList = await apiClient.getDrivers() as Driver[];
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
            <div className="space-y-3">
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
                        {driver.email}{driver.phone ? ` · ${driver.phone}` : ""}
                      </p>
                    </div>
                  </label>
                ))}
              </div>

              <Button
                onClick={handleAssign}
                disabled={!selectedDriver}
                loading={assigning}
              >
                Assign Selected Driver
              </Button>
            </div>
          ) : (
            <p className="text-sm text-gray-500 dark:text-purple-400">
              No drivers found in your company. Add drivers from the Fleet page first.
            </p>
          )}
        </div>
      )}

      {/* Driver assignment info - for already assigned loads */}
      {load.status === "assigned" && load.driver_id && (
        <div className="bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800 p-6">
          <h2 className="font-semibold text-green-800 dark:text-green-200">Driver Assigned</h2>
          <p className="text-sm text-green-700 dark:text-green-300 mt-1">
            This load has been assigned and is awaiting driver acceptance.
          </p>
        </div>
      )}
    </div>
  );
}
