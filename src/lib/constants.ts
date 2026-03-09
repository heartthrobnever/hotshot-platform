export const PLATFORM_FEE_PERCENT = 6.0;

export const ROLE_PERMISSIONS: Record<string, Set<string>> = {
  admin: new Set([
    "manage_users",
    "manage_companies",
    "manage_loads",
    "view_all_loads",
    "view_analytics",
    "manage_platform",
  ]),
  shipper: new Set([
    "create_load",
    "edit_own_loads",
    "cancel_own_loads",
    "view_own_loads",
    "view_bids",
    "accept_bid",
    "message_dispatcher",
    "rate_dispatcher",
    "view_tracking",
  ]),
  dispatcher: new Set([
    "view_available_loads",
    "bid_on_load",
    "claim_load",
    "assign_driver",
    "manage_own_drivers",
    "message_shipper",
    "message_driver",
    "view_tracking",
    "manage_fleet",
  ]),
  driver: new Set([
    "view_assigned_loads",
    "accept_assignment",
    "decline_assignment",
    "update_load_status",
    "update_location",
    "message_dispatcher",
    "upload_documents",
  ]),
};

export function hasPermission(role: string, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export const VALID_LOAD_TRANSITIONS: Record<string, string[]> = {
  accepted: ["picked_up"],
  picked_up: ["in_transit"],
  in_transit: ["delivered"],
};

export const LOAD_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  posted: "Posted",
  claimed: "Claimed",
  assigned: "Assigned",
  accepted: "Accepted",
  picked_up: "Picked Up",
  in_transit: "In Transit",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const LOAD_STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-800",
  posted: "bg-blue-100 text-blue-800",
  claimed: "bg-yellow-100 text-yellow-800",
  assigned: "bg-purple-100 text-purple-800",
  accepted: "bg-indigo-100 text-indigo-800",
  picked_up: "bg-orange-100 text-orange-800",
  in_transit: "bg-cyan-100 text-cyan-800",
  delivered: "bg-green-100 text-green-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-800",
};
