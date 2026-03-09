import { PLATFORM_FEE_PERCENT } from "./constants";

export interface FuelPriceByState {
  state: string;
  price_per_gallon: number;
}

export interface VehicleInfo {
  mpg_loaded: number | null;
  mpg_empty: number | null;
  fuel_type: string;
  cost_per_mile: number | null;
  tank_capacity_gallons: number | null;
}

export interface RouteEstimate {
  distance_miles: number;
  origin_state: string;
  dest_state: string;
  // States the route passes through (if known)
  route_states?: string[];
}

export interface ProfitabilityResult {
  // Revenue
  rate_offered: number;
  platform_fee: number;
  net_revenue: number;

  // Fuel costs
  fuel_gallons_needed: number;
  avg_fuel_price: number;
  fuel_cost: number;

  // Per-mile
  rate_per_mile: number;
  cost_per_mile: number;
  profit_per_mile: number;

  // Totals
  estimated_profit: number;
  profit_margin_percent: number;

  // Fuel stops
  fuel_stops_needed: number;
  range_per_tank_miles: number;
}

/**
 * Calculate profitability for a load given vehicle info and fuel prices.
 */
export function calculateProfitability(
  rateOffered: number,
  distanceMiles: number,
  vehicle: VehicleInfo,
  fuelPrices: FuelPriceByState[]
): ProfitabilityResult {
  const mpg = vehicle.mpg_loaded || 8; // default hotshot MPG
  const tankCapacity = vehicle.tank_capacity_gallons || 34;

  // Revenue
  const platformFee = rateOffered * (PLATFORM_FEE_PERCENT / 100);
  const netRevenue = rateOffered - platformFee;

  // Fuel calculation
  const fuelGallonsNeeded = distanceMiles / mpg;

  // Average fuel price across route states (or all available prices)
  const avgFuelPrice =
    fuelPrices.length > 0
      ? fuelPrices.reduce((sum, fp) => sum + fp.price_per_gallon, 0) / fuelPrices.length
      : 3.50; // fallback national average

  const fuelCost = fuelGallonsNeeded * avgFuelPrice;

  // Per-mile metrics
  const ratePerMile = distanceMiles > 0 ? rateOffered / distanceMiles : 0;
  const costPerMile = vehicle.cost_per_mile || (distanceMiles > 0 ? fuelCost / distanceMiles : 0);
  const totalOperatingCost = costPerMile * distanceMiles;
  const profitPerMile = distanceMiles > 0 ? (netRevenue - totalOperatingCost) / distanceMiles : 0;

  // Fuel stops
  const rangPerTank = tankCapacity * mpg;
  const fuelStopsNeeded = Math.max(0, Math.ceil(distanceMiles / rangPerTank) - 1);

  // Profit
  const estimatedProfit = netRevenue - totalOperatingCost;
  const profitMargin = rateOffered > 0 ? (estimatedProfit / rateOffered) * 100 : 0;

  return {
    rate_offered: rateOffered,
    platform_fee: Math.round(platformFee * 100) / 100,
    net_revenue: Math.round(netRevenue * 100) / 100,
    fuel_gallons_needed: Math.round(fuelGallonsNeeded * 10) / 10,
    avg_fuel_price: Math.round(avgFuelPrice * 100) / 100,
    fuel_cost: Math.round(fuelCost * 100) / 100,
    rate_per_mile: Math.round(ratePerMile * 100) / 100,
    cost_per_mile: Math.round(costPerMile * 100) / 100,
    profit_per_mile: Math.round(profitPerMile * 100) / 100,
    estimated_profit: Math.round(estimatedProfit * 100) / 100,
    profit_margin_percent: Math.round(profitMargin * 10) / 10,
    fuel_stops_needed: fuelStopsNeeded,
    range_per_tank_miles: Math.round(rangPerTank),
  };
}
