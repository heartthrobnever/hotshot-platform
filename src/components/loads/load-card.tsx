"use client";

import { LOAD_STATUS_LABELS, LOAD_STATUS_COLORS } from "@/lib/constants";
import Badge from "@/components/ui/badge";
import type { Load } from "@/types/database";

export interface LoadEstimate {
  fuel_cost: number;
  fuel_gallons_needed: number;
  avg_fuel_price: number;
  estimated_profit: number;
  profit_margin_percent: number;
  platform_fee: number;
  cost_per_mile: number;
  profit_per_mile: number;
  fuel_stops_needed: number;
  range_per_tank_miles: number;
}

interface LoadCardProps {
  load: Load;
  onClick?: () => void;
  actions?: React.ReactNode;
  estimate?: LoadEstimate | null;
}

export default function LoadCard({ load, onClick, actions, estimate }: LoadCardProps) {
  return (
    <div
      className={`bg-white dark:bg-purple-900 rounded-xl border border-gray-200 dark:border-purple-800 shadow-sm px-6 py-4 space-y-3 ${
        onClick ? "cursor-pointer hover:shadow-md transition-shadow" : ""
      }`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-mono text-gray-500 dark:text-purple-400">{load.reference_number}</span>
        <Badge className={LOAD_STATUS_COLORS[load.status]}>
          {LOAD_STATUS_LABELS[load.status]}
        </Badge>
      </div>

      <div className="flex items-center space-x-2 text-sm">
        <div className="flex-1">
          <p className="font-medium text-gray-900 dark:text-purple-100">
            {load.origin_city}, {load.origin_state}
          </p>
          <p className="text-gray-500 dark:text-purple-400 text-xs truncate">{load.origin_address}</p>
        </div>
        <svg className="h-5 w-5 text-gray-400 dark:text-purple-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
        </svg>
        <div className="flex-1 text-right">
          <p className="font-medium text-gray-900 dark:text-purple-100">
            {load.dest_city}, {load.dest_state}
          </p>
          <p className="text-gray-500 dark:text-purple-400 text-xs truncate">{load.dest_address}</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-600 dark:text-purple-300 border-t border-gray-100 dark:border-purple-800 pt-3">
        <div className="flex space-x-4">
          <span>{load.weight_lbs?.toLocaleString()} lbs</span>
          {load.trailer_type_required && (
            <span className="capitalize">{load.trailer_type_required.replace("_", " ")}</span>
          )}
          {load.distance_miles && <span>{Math.round(load.distance_miles)} mi</span>}
        </div>
        <div className="text-right">
          <p className="font-semibold text-green-700 dark:text-green-400">${load.rate_offered?.toLocaleString()}</p>
          {load.rate_per_mile && (
            <p className="text-xs text-gray-500">${load.rate_per_mile.toFixed(2)}/mi</p>
          )}
        </div>
      </div>

      <div className="text-xs text-gray-500 dark:text-purple-400">
        Pickup: {new Date(load.pickup_date).toLocaleDateString()}
        {load.delivery_date && (
          <> &middot; Delivery: {new Date(load.delivery_date).toLocaleDateString()}</>
        )}
      </div>

      {/* Profitability Estimate */}
      {estimate && (
        <div className="border-t border-gray-100 dark:border-purple-800 pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-purple-400">
              Route Estimate
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                estimate.estimated_profit > 0
                  ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                  : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
              }`}
            >
              {estimate.estimated_profit > 0 ? "+" : ""}${estimate.estimated_profit.toLocaleString()} profit
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-gray-500 dark:text-purple-400">Fuel Cost</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">
                ${estimate.fuel_cost.toLocaleString()}
              </p>
              <p className="text-gray-400 dark:text-purple-500">
                {estimate.fuel_gallons_needed} gal @ ${estimate.avg_fuel_price}/gal
              </p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-purple-400">Platform Fee</p>
              <p className="font-medium text-gray-900 dark:text-purple-100">
                ${estimate.platform_fee.toLocaleString()}
              </p>
              <p className="text-gray-400 dark:text-purple-500">6% of rate</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-purple-400">Profit/Mile</p>
              <p className={`font-medium ${estimate.profit_per_mile > 0 ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                ${estimate.profit_per_mile.toFixed(2)}/mi
              </p>
              <p className="text-gray-400 dark:text-purple-500">
                {estimate.profit_margin_percent}% margin
              </p>
            </div>
          </div>
          {estimate.fuel_stops_needed > 0 && (
            <p className="text-xs text-gray-500 dark:text-purple-400">
              {estimate.fuel_stops_needed} fuel stop{estimate.fuel_stops_needed > 1 ? "s" : ""} needed
              (range: {estimate.range_per_tank_miles} mi/tank)
            </p>
          )}
        </div>
      )}

      {actions && (
        <div className="flex space-x-2 pt-2 border-t border-gray-100 dark:border-purple-800" onClick={(e) => e.stopPropagation()}>
          {actions}
        </div>
      )}
    </div>
  );
}
