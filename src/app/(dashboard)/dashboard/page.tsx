"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import LoadCard from "@/components/loads/load-card";
import type { Load } from "@/types/database";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [loads, setLoads] = useState<Load[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      try {
        let loadsData: Load[] = [];

        if (user.role === "shipper") {
          loadsData = await apiClient.getMyLoads();
        } else if (user.role === "dispatcher") {
          loadsData = await apiClient.getCompanyLoads();
        } else if (user.role === "driver") {
          loadsData = await apiClient.getAssignedLoads();
        }

        setLoads(loadsData.slice(0, 5));

        const unread = await apiClient.getUnreadMessages();
        setUnreadCount(unread.length);
      } catch {
        // API may not be connected yet
      } finally {
        setLoadingData(false);
      }
    };

    fetchData();
  }, [user]);

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">
          Welcome back, {user.first_name}
        </h1>
        <p className="text-gray-500 dark:text-purple-400 mt-1 capitalize">{user.role} Dashboard</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardContent>
            <p className="text-sm text-gray-500 dark:text-purple-400">Active Loads</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-purple-100 mt-1">
              {loads.filter((l) => !["completed", "cancelled", "draft"].includes(l.status)).length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-gray-500 dark:text-purple-400">Unread Messages</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-purple-100 mt-1">{unreadCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-gray-500 dark:text-purple-400">Total Loads</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-purple-100 mt-1">{loads.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {user.role === "shipper" && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold dark:text-purple-100">Quick Actions</h2>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link
                href="/loads/new"
                className="flex items-center justify-between p-3 bg-blue-50 dark:bg-purple-800 rounded-lg hover:bg-blue-100 dark:hover:bg-purple-750 transition-colors"
              >
                <span className="font-medium text-blue-700 dark:text-purple-200">Post a New Load</span>
                <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Link>
              <Link
                href="/loads"
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-purple-850 rounded-lg hover:bg-gray-100 dark:hover:bg-purple-800 transition-colors"
              >
                <span className="font-medium text-gray-700 dark:text-purple-200">View My Loads</span>
                <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </CardContent>
          </Card>
        )}

        {user.role === "dispatcher" && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold dark:text-purple-100">Quick Actions</h2>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link
                href="/loads/available"
                className="flex items-center justify-between p-3 bg-green-50 dark:bg-purple-800 rounded-lg hover:bg-green-100 dark:hover:bg-purple-750 transition-colors"
              >
                <span className="font-medium text-green-700 dark:text-purple-200">Browse Available Loads</span>
                <svg className="w-5 h-5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </Link>
              <Link
                href="/loads"
                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-purple-850 rounded-lg hover:bg-gray-100 dark:hover:bg-purple-800 transition-colors"
              >
                <span className="font-medium text-gray-700 dark:text-purple-200">Company Loads</span>
                <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </CardContent>
          </Card>
        )}

        {user.role === "driver" && (
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold dark:text-purple-100">Quick Actions</h2>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link
                href="/loads"
                className="flex items-center justify-between p-3 bg-orange-50 dark:bg-purple-800 rounded-lg hover:bg-orange-100 dark:hover:bg-purple-750 transition-colors"
              >
                <span className="font-medium text-orange-700 dark:text-purple-200">View Assigned Loads</span>
                <svg className="w-5 h-5 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold dark:text-purple-100">Messages</h2>
          </CardHeader>
          <CardContent>
            {unreadCount > 0 ? (
              <Link
                href="/messages"
                className="flex items-center justify-between p-3 bg-yellow-50 dark:bg-purple-800 rounded-lg hover:bg-yellow-100 dark:hover:bg-purple-750 transition-colors"
              >
                <span className="font-medium text-yellow-700 dark:text-purple-200">
                  {unreadCount} unread message{unreadCount !== 1 ? "s" : ""}
                </span>
                <svg className="w-5 h-5 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ) : (
              <p className="text-gray-500 dark:text-purple-400 text-sm">No unread messages</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Loads */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold dark:text-purple-100">Recent Loads</h2>
        </CardHeader>
        <CardContent>
          {loadingData ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
            </div>
          ) : loads.length > 0 ? (
            <div className="space-y-4">
              {loads.map((load) => (
                <LoadCard key={load.id} load={load} />
              ))}
            </div>
          ) : (
            <p className="text-gray-500 dark:text-purple-400 text-sm text-center py-8">
              No loads yet.{" "}
              {user.role === "shipper" && (
                <Link href="/loads/new" className="text-blue-600 dark:text-purple-400 hover:underline">
                  Post your first load
                </Link>
              )}
              {user.role === "dispatcher" && (
                <Link href="/loads/available" className="text-blue-600 dark:text-purple-400 hover:underline">
                  Browse available loads
                </Link>
              )}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
