import type { UserResponse, Load, Message } from "@/types/database";

interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: UserResponse;
}

const API_BASE = "/api";

class ApiClient {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      if (typeof window !== "undefined") {
        localStorage.setItem("access_token", token);
      }
    } else {
      if (typeof window !== "undefined") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
      }
    }
  }

  getToken(): string | null {
    if (this.token) return this.token;
    if (typeof window !== "undefined") {
      return localStorage.getItem("access_token");
    }
    return null;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: "Request failed" }));
      const message = error.details
        ? `${error.error}: ${error.details}`
        : error.error || `HTTP ${response.status}`;
      throw new Error(message);
    }

    return response.json();
  }

  // Auth
  async register(data: {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    role: string;
    phone?: string;
    company_name?: string;
  }) {
    return this.request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async login(email: string, password: string) {
    return this.request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  async refreshToken(refreshToken: string) {
    return this.request<{
      access_token: string;
      refresh_token: string;
    }>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  }

  // Users
  async getProfile() {
    return this.request<UserResponse>("/users/me");
  }

  async getDrivers() {
    return this.request("/users/drivers");
  }

  async searchIndependentDrivers(q: string) {
    return this.request(`/users/drivers/search?q=${encodeURIComponent(q)}`);
  }

  async addDriver(data: {
    email: string;
    first_name: string;
    last_name: string;
    phone?: string;
    password?: string;
  }) {
    return this.request("/users/drivers", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateLocation(lat: number, lng: number) {
    return this.request("/users/location", {
      method: "POST",
      body: JSON.stringify({ lat, lng }),
    });
  }

  // Loads
  async createLoad(data: Record<string, unknown>) {
    return this.request("/loads", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getLoad(id: string) {
    return this.request(`/loads?id=${id}`);
  }

  async postLoad(id: string) {
    return this.request(`/loads/${id}/post`, { method: "POST" });
  }

  async getMyLoads(status?: string) {
    const params = status ? `?status=${status}` : "";
    return this.request<Load[]>(`/loads/my-loads${params}`);
  }

  async getAvailableLoads(filters?: {
    origin_state?: string;
    dest_state?: string;
    min_rate?: number;
    trailer_type?: string;
  }) {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          params.set(key, String(val));
        }
      });
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.request<Load[]>(`/loads/available${query}`);
  }

  async claimLoad(loadId: string, offeredRate?: number) {
    return this.request("/loads/claim", {
      method: "POST",
      body: JSON.stringify({ load_id: loadId, offered_rate: offeredRate }),
    });
  }

  async assignDriver(loadId: string, driverId: string) {
    return this.request("/loads/assign", {
      method: "POST",
      body: JSON.stringify({ load_id: loadId, driver_id: driverId }),
    });
  }

  async getAssignedLoads() {
    return this.request<Load[]>("/loads/assigned");
  }

  async getCompanyLoads(status?: string) {
    const params = status ? `?status=${status}` : "";
    return this.request<Load[]>(`/loads/company-loads${params}`);
  }

  async acceptLoad(loadId: string) {
    return this.request(`/loads/${loadId}/accept`, { method: "POST" });
  }

  async updateLoadStatus(data: {
    load_id: string;
    status: string;
    notes?: string;
    lat?: number;
    lng?: number;
  }) {
    return this.request("/loads/update-status", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Profitability
  async getLoadEstimate(loadId: string, vehicleId?: string) {
    const params = new URLSearchParams({ load_id: loadId });
    if (vehicleId) params.set("vehicle_id", vehicleId);
    return this.request<{
      load_id: string;
      reference_number: string;
      origin: string;
      destination: string;
      rate_offered: number;
      platform_fee: number;
      net_revenue: number;
      fuel_gallons_needed: number;
      avg_fuel_price: number;
      fuel_cost: number;
      rate_per_mile: number;
      cost_per_mile: number;
      profit_per_mile: number;
      estimated_profit: number;
      profit_margin_percent: number;
      fuel_stops_needed: number;
      range_per_tank_miles: number;
    }>(`/loads/estimate?${params.toString()}`);
  }

  // Route
  async getRoute(
    loadId: string,
    coords?: { originLat: number; originLng: number; destLat: number; destLng: number }
  ) {
    const params = new URLSearchParams({ load_id: loadId });
    if (coords) {
      params.set("origin_lat", String(coords.originLat));
      params.set("origin_lng", String(coords.originLng));
      params.set("dest_lat",   String(coords.destLat));
      params.set("dest_lng",   String(coords.destLng));
    }
    return this.request<{
      polyline: string;
      distance_meters: number;
      duration_seconds: number;
      via: string[];
      cached: boolean;
    }>(`/route?${params.toString()}`);
  }

  // Messages
  async sendMessage(loadId: string, content: string) {
    return this.request("/messages", {
      method: "POST",
      body: JSON.stringify({ load_id: loadId, content }),
    });
  }

  async getLoadMessages(loadId: string) {
    return this.request(`/messages?load_id=${loadId}`);
  }

  async getUnreadMessages() {
    return this.request<Message[]>("/messages/unread");
  }

  async getConversations() {
    return this.request<
      Array<{
        load_id: string;
        reference_number: string;
        route: string;
        status: string;
        participants: string[];
        unread_count: number;
        last_message: {
          content: string;
          sender_name: string;
          sender_role: string;
          created_at: string;
        } | null;
      }>
    >("/messages/conversations");
  }
}

export const apiClient = new ApiClient();
