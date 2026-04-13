// ============ Enums ============

export type UserRole = "admin" | "shipper" | "dispatcher" | "driver";

export type LoadStatus =
  | "draft"
  | "posted"
  | "claimed"
  | "assigned"
  | "accepted"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "completed"
  | "cancelled";

export type TrailerType =
  | "flatbed"
  | "gooseneck"
  | "lowboy"
  | "step_deck"
  | "enclosed"
  | "reefer";

export type FuelType = "diesel" | "regular" | "midgrade" | "premium";

export type CompanyType = "shipper" | "trucking";

// ============ Database Row Types ============

export interface Company {
  id: string;
  name: string;
  company_type: CompanyType;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  mc_number: string | null;
  dot_number: string | null;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  email: string;
  hashed_password: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: UserRole;
  company_id: string | null;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  last_login: string | null;
  assigned_vehicle_id: string | null;
  current_lat: number | null;
  current_lng: number | null;
  location_updated_at: string | null;
}

export interface Vehicle {
  id: string;
  company_id: string;
  name: string | null;
  vin: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  truck_class: number | null;
  max_payload_lbs: number;
  trailer_type: TrailerType | null;
  trailer_length_ft: number | null;
  fuel_type: FuelType;
  mpg_loaded: number | null;
  mpg_empty: number | null;
  tank_capacity_gallons: number | null;
  cost_per_mile: number | null;
  is_active: boolean;
}

export interface Load {
  id: string;
  reference_number: string;
  shipper_company_id: string;
  trucking_company_id: string | null;
  driver_id: string | null;
  origin_company_name: string | null;
  origin_address: string;
  origin_city: string;
  origin_state: string;
  origin_zip: string | null;
  origin_lat: number | null;
  origin_lng: number | null;
  origin_contact_name: string | null;
  origin_contact_phone: string | null;
  dest_company_name: string | null;
  dest_address: string;
  dest_city: string;
  dest_state: string;
  dest_zip: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_contact_name: string | null;
  dest_contact_phone: string | null;
  pickup_date: string;
  pickup_window_start: string | null;
  pickup_window_end: string | null;
  delivery_date: string | null;
  delivery_window_start: string | null;
  delivery_window_end: string | null;
  description: string | null;
  weight_lbs: number;
  piece_count: number | null;
  dimensions: string | null;
  commodity_type: string | null;
  trailer_type_required: TrailerType | null;
  requires_tarping: boolean;
  requires_chains: boolean;
  hazmat: boolean;
  special_instructions: string | null;
  rate_offered: number;
  rate_agreed: number | null;
  platform_fee: number | null;
  distance_miles: number | null;
  rate_per_mile: number | null;
  route_polyline: string | null;
  route_distance_meters: number | null;
  route_duration_seconds: number | null;
  route_via: string | null;          // JSON-encoded string[] of major highway names
  route_cached_at: string | null;
  status: LoadStatus;
  created_at: string;
  posted_at: string | null;
  claimed_at: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
}

export interface LoadStatusUpdate {
  id: string;
  load_id: string;
  user_id: string;
  status: LoadStatus;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  created_at: string;
}

export interface Message {
  id: string;
  load_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface FuelPrice {
  id: string;
  state: string;
  city: string | null;
  fuel_type: FuelType;
  price_per_gallon: number;
  source: string;
  fetched_at: string;
  expires_at: string | null;
}

export interface MarketZone {
  id: string;
  state: string;
  city: string | null;
  avg_loads_per_day: number;
  avg_rate_per_mile: number;
  demand_score: number;
  last_calculated_at: string;
}

// ============ API Request/Response Types ============

export interface RegisterRequest {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone?: string;
  role: UserRole;
  company_name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: UserResponse;
}

export interface UserResponse {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  role: UserRole;
  company_id: string | null;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface LoadCreateRequest {
  origin_company_name?: string;
  origin_address: string;
  origin_city: string;
  origin_state: string;
  origin_zip?: string;
  origin_contact_name?: string;
  origin_contact_phone?: string;
  dest_company_name?: string;
  dest_address: string;
  dest_city: string;
  dest_state: string;
  dest_zip?: string;
  dest_contact_name?: string;
  dest_contact_phone?: string;
  pickup_date: string;
  pickup_window_start?: string;
  pickup_window_end?: string;
  delivery_date?: string;
  description?: string;
  weight_lbs: number;
  piece_count?: number;
  commodity_type?: string;
  trailer_type_required?: TrailerType;
  requires_tarping?: boolean;
  requires_chains?: boolean;
  hazmat?: boolean;
  special_instructions?: string;
  rate_offered: number;
}

export interface ClaimLoadRequest {
  load_id: string;
  offered_rate?: number;
}

export interface AssignDriverRequest {
  load_id: string;
  driver_id: string;
}

export interface UpdateLoadStatusRequest {
  load_id: string;
  status: LoadStatus;
  notes?: string;
  lat?: number;
  lng?: number;
}

export interface MessageCreateRequest {
  load_id: string;
  content: string;
}

export interface LocationUpdateRequest {
  lat: number;
  lng: number;
}
