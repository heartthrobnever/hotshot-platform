"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import LoadCard from "@/components/loads/load-card";
import type { LoadEstimate } from "@/components/loads/load-card";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import type { Load } from "@/types/database";

export default function AvailableLoadsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [loads, setLoads] = useState<Load[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [estimates, setEstimates] = useState<Record<string, LoadEstimate>>({});
  const [showEstimates, setShowEstimates] = useState(true);
  const [filters, setFilters] = useState({
    origin_state: "",
    dest_state: "",
    min_rate: "",
  });

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  const fetchEstimates = async (loadsToEstimate: Load[]) => {
    const results: Record<string, LoadEstimate> = {};
    await Promise.all(
      loadsToEstimate.map(async (load) => {
        try {
          const est = await apiClient.getLoadEstimate(load.id);
          results[load.id] = est;
        } catch {
          // Skip failed estimates
        }
      })
    );
    setEstimates(results);
  };

  const fetchLoads = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getAvailableLoads({
        origin_state: filters.origin_state || undefined,
        dest_state: filters.dest_state || undefined,
        min_rate: filters.min_rate ? parseFloat(filters.min_rate) : undefined,
      });
      setLoads(data);

      // Fetch estimates for all loads in parallel
      if (showEstimates) {
        fetchEstimates(data);
      }
    } catch {
      // API may not be connected
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === "dispatcher" || user?.role === "driver") {
      fetchLoads();
    }
  }, [user]);

  const handleClaim = async (loadId: string) => {
    setClaiming(loadId);
    try {
      await apiClient.claimLoad(loadId);
      setLoads(loads.filter((l) => l.id !== loadId));
      const newEstimates = { ...estimates };
      delete newEstimates[loadId];
      setEstimates(newEstimates);
    } catch {
      // Handle error
    } finally {
      setClaiming(null);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (user.role !== "dispatcher" && user.role !== "driver") {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <p className="text-gray-500 dark:text-purple-400">
          Only dispatchers and drivers can browse available loads.
        </p>
      </div>
    );
  }

  const claimLabel = user.role === "driver" ? "Claim & Accept" : "Claim Load";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">Available Loads</h1>
        <button
          onClick={() => setShowEstimates(!showEstimates)}
          className={`text-sm px-3 py-1.5 rounded-full font-medium transition-colors ${
            showEstimates
              ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
              : "bg-gray-100 text-gray-600 dark:bg-purple-800 dark:text-purple-300"
          }`}
        >
          {showEstimates ? "Estimates ON" : "Estimates OFF"}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 p-4 mb-6">
        <div className="flex flex-wrap gap-4 items-end">
          <Input
            id="origin_state"
            label="Origin State"
            value={filters.origin_state}
            onChange={(e) => setFilters({ ...filters, origin_state: e.target.value })}
            placeholder="TX"
            className="w-24"
          />
          <Input
            id="dest_state"
            label="Dest State"
            value={filters.dest_state}
            onChange={(e) => setFilters({ ...filters, dest_state: e.target.value })}
            placeholder="CA"
            className="w-24"
          />
          <Input
            id="min_rate"
            label="Min Rate ($)"
            type="number"
            value={filters.min_rate}
            onChange={(e) => setFilters({ ...filters, min_rate: e.target.value })}
            placeholder="500"
            className="w-32"
          />
          <Button onClick={fetchLoads} variant="secondary">
            Search
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : loads.length > 0 ? (
        <div className="grid gap-4">
          {loads.map((load) => (
            <LoadCard
              key={load.id}
              load={load}
              estimate={showEstimates ? estimates[load.id] || null : null}
              actions={
                <Button
                  size="sm"
                  loading={claiming === load.id}
                  onClick={() => handleClaim(load.id)}
                >
                  {claimLabel}
                </Button>
              }
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <p className="text-gray-500 dark:text-purple-400">No available loads matching your criteria</p>
        </div>
      )}
    </div>
  );
}
