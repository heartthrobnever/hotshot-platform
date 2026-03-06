"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import LoadCard from "@/components/loads/load-card";
import Button from "@/components/ui/button";
import type { Load } from "@/types/database";

export default function LoadsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [loads, setLoads] = useState<Load[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [posting, setPosting] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  const fetchLoads = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let data: Load[] = [];
      if (user.role === "shipper") {
        data = await apiClient.getMyLoads(statusFilter || undefined);
      } else if (user.role === "dispatcher") {
        data = await apiClient.getCompanyLoads(statusFilter || undefined);
      } else if (user.role === "driver") {
        data = await apiClient.getAssignedLoads();
      }
      setLoads(data);
    } catch {
      // API may not be connected
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLoads();
  }, [user, statusFilter]);

  const handlePost = async (loadId: string) => {
    setPosting(loadId);
    try {
      await apiClient.postLoad(loadId);
      // Refresh loads list
      await fetchLoads();
    } catch {
      // Handle error
    } finally {
      setPosting(null);
    }
  };

  const handleAccept = async (loadId: string) => {
    setAccepting(loadId);
    try {
      await apiClient.acceptLoad(loadId);
      await fetchLoads();
    } catch {
      // Handle error
    } finally {
      setAccepting(null);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const title =
    user.role === "shipper"
      ? "My Loads"
      : user.role === "dispatcher"
        ? "Company Loads"
        : "Assigned Loads";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">{title}</h1>
        {user.role === "shipper" && (
          <Button onClick={() => router.push("/loads/new")}>Post New Load</Button>
        )}
      </div>

      {/* Status Filter */}
      {user.role !== "driver" && (
        <div className="flex space-x-2 mb-6 overflow-x-auto pb-2">
          {["", "draft", "posted", "claimed", "assigned", "in_transit", "delivered"].map(
            (status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                  statusFilter === status
                    ? "bg-blue-600 text-white dark:bg-purple-600"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-purple-800 dark:text-purple-300 dark:hover:bg-purple-750"
                }`}
              >
                {status ? status.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase()) : "All"}
              </button>
            )
          )}
        </div>
      )}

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
              onClick={() => router.push(`/loads/${load.id}`)}
              actions={
                user.role === "shipper" && load.status === "draft" ? (
                  <Button
                    size="sm"
                    loading={posting === load.id}
                    onClick={() => handlePost(load.id)}
                  >
                    Post Load
                  </Button>
                ) : user.role === "dispatcher" && load.status === "claimed" ? (
                  <Button
                    size="sm"
                    onClick={() => router.push(`/loads/${load.id}`)}
                  >
                    Assign Driver
                  </Button>
                ) : user.role === "driver" && load.status === "assigned" ? (
                  <Button
                    size="sm"
                    loading={accepting === load.id}
                    onClick={() => handleAccept(load.id)}
                  >
                    Accept Load
                  </Button>
                ) : user.role === "driver" && load.status === "accepted" ? (
                  <Button
                    size="sm"
                    onClick={() => router.push(`/loads/${load.id}`)}
                  >
                    Start Pickup
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <p className="text-gray-500 dark:text-purple-400">No loads found</p>
        </div>
      )}
    </div>
  );
}
