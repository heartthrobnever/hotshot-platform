"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import TruckBackground from "@/components/ui/truck-background";

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.push("/dashboard");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-[80vh]">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-blue-600 to-blue-800 dark:from-purple-800 dark:to-purple-950 text-white">
        <TruckBackground />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
          <div className="max-w-3xl">
            <h1 className="text-4xl sm:text-5xl font-bold leading-tight">
              Direct Freight Marketplace
            </h1>
            <p className="mt-6 text-xl text-blue-100 dark:text-purple-200">
              Connecting shippers with dispatchers and drivers — cutting out the broker.
              Save 10-15% on every load.
            </p>
            <div className="mt-10 flex space-x-4">
              <Link
                href="/register"
                className="bg-white text-blue-700 px-8 py-3 rounded-lg font-semibold hover:bg-blue-50 dark:bg-purple-600 dark:text-white dark:hover:bg-purple-500 transition-colors"
              >
                Get Started
              </Link>
              <Link
                href="/login"
                className="border-2 border-white text-white px-8 py-3 rounded-lg font-semibold hover:bg-white/10 transition-colors"
              >
                Login
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* How It Works */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-purple-100">How It Works</h2>

        <div className="mt-4 text-center text-gray-500 dark:text-purple-400 max-w-2xl mx-auto">
          <div className="flex items-center justify-center space-x-2 text-sm">
            <span className="line-through">Shipper &rarr; Broker (15-20% cut) &rarr; Dispatcher &rarr; Driver</span>
          </div>
          <div className="mt-2 font-semibold text-blue-700 dark:text-purple-300">
            Shipper &rarr; Platform (5-8% fee) &rarr; Dispatcher &rarr; Driver
          </div>
        </div>

        <div className="mt-16 grid md:grid-cols-3 gap-8">
          <div className="text-center">
            <div className="w-16 h-16 bg-blue-100 dark:bg-purple-800 rounded-2xl flex items-center justify-center mx-auto">
              <svg className="w-8 h-8 text-blue-600 dark:text-purple-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <h3 className="mt-4 text-lg font-semibold dark:text-purple-100">Shippers Post Loads</h3>
            <p className="mt-2 text-gray-600 dark:text-purple-300">
              Post your freight with pickup/delivery details and rate. Get matched with qualified carriers.
            </p>
          </div>

          <div className="text-center">
            <div className="w-16 h-16 bg-green-100 dark:bg-purple-800 rounded-2xl flex items-center justify-center mx-auto">
              <svg className="w-8 h-8 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <h3 className="mt-4 text-lg font-semibold dark:text-purple-100">Dispatchers Claim & Assign</h3>
            <p className="mt-2 text-gray-600 dark:text-purple-300">
              Browse loads with profitability scoring. Claim the best opportunities and assign to your drivers.
            </p>
          </div>

          <div className="text-center">
            <div className="w-16 h-16 bg-orange-100 dark:bg-purple-800 rounded-2xl flex items-center justify-center mx-auto">
              <svg className="w-8 h-8 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h3 className="mt-4 text-lg font-semibold dark:text-purple-100">Drivers Deliver</h3>
            <p className="mt-2 text-gray-600 dark:text-purple-300">
              Accept loads, update status in real-time, and get paid faster with less overhead.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
