import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/messages/conversations - Get all conversations (loads) for the current user
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const supabase = createAdminClient();

  // Get loads user is involved in
  let loadsQuery = supabase
    .from("loads")
    .select("id, reference_number, origin_city, origin_state, dest_city, dest_state, status, shipper_company_id, trucking_company_id, driver_id");

  if (user.role === "driver") {
    loadsQuery = loadsQuery.eq("driver_id", user.id);
  } else {
    loadsQuery = loadsQuery.or(
      `shipper_company_id.eq.${user.company_id},trucking_company_id.eq.${user.company_id}`
    );
  }

  // Only include loads that are past draft status (active loads)
  loadsQuery = loadsQuery.neq("status", "draft");

  const { data: loads, error: loadsError } = await loadsQuery;

  if (loadsError || !loads || loads.length === 0) {
    return NextResponse.json([]);
  }

  const loadIds = loads.map((l) => l.id);

  // Get the latest message for each load
  const { data: messages, error: msgError } = await supabase
    .from("messages")
    .select("*")
    .in("load_id", loadIds)
    .order("created_at", { ascending: false });

  if (msgError) {
    return NextResponse.json({ error: "Failed to fetch messages" }, { status: 500 });
  }

  // Get unread counts per load
  const { data: unreadMessages } = await supabase
    .from("messages")
    .select("load_id")
    .in("load_id", loadIds)
    .neq("sender_id", user.id)
    .eq("is_read", false);

  const unreadCounts: Record<string, number> = {};
  if (unreadMessages) {
    for (const msg of unreadMessages) {
      unreadCounts[msg.load_id] = (unreadCounts[msg.load_id] || 0) + 1;
    }
  }

  // Get unique sender IDs for participant info
  const senderIds = new Set<string>();
  if (messages) {
    for (const msg of messages) {
      senderIds.add(msg.sender_id);
    }
  }

  // Get participant info from all involved companies and drivers
  const allCompanyIds = new Set<string>();
  const allDriverIds = new Set<string>();
  for (const load of loads) {
    if (load.shipper_company_id) allCompanyIds.add(load.shipper_company_id);
    if (load.trucking_company_id) allCompanyIds.add(load.trucking_company_id);
    if (load.driver_id) allDriverIds.add(load.driver_id);
  }

  // Get company names
  const companyNames: Record<string, string> = {};
  if (allCompanyIds.size > 0) {
    const { data: companies } = await supabase
      .from("companies")
      .select("id, name")
      .in("id", Array.from(allCompanyIds));
    if (companies) {
      for (const c of companies) {
        companyNames[c.id] = c.name;
      }
    }
  }

  // Get sender names
  const userNames: Record<string, { first_name: string; last_name: string; role: string }> = {};
  if (senderIds.size > 0) {
    const { data: users } = await supabase
      .from("users")
      .select("id, first_name, last_name, role")
      .in("id", Array.from(senderIds));
    if (users) {
      for (const u of users) {
        userNames[u.id] = { first_name: u.first_name, last_name: u.last_name, role: u.role };
      }
    }
  }

  // Also get driver user info
  if (allDriverIds.size > 0) {
    const { data: drivers } = await supabase
      .from("users")
      .select("id, first_name, last_name, role")
      .in("id", Array.from(allDriverIds));
    if (drivers) {
      for (const d of drivers) {
        if (!userNames[d.id]) {
          userNames[d.id] = { first_name: d.first_name, last_name: d.last_name, role: d.role };
        }
      }
    }
  }

  // Build latest message map
  const latestMessageByLoad: Record<string, typeof messages[0]> = {};
  if (messages) {
    for (const msg of messages) {
      if (!latestMessageByLoad[msg.load_id]) {
        latestMessageByLoad[msg.load_id] = msg;
      }
    }
  }

  // Build conversations list
  const conversations = loads.map((load) => {
    const lastMessage = latestMessageByLoad[load.id] || null;
    const participants: string[] = [];

    // Add shipper company
    if (load.shipper_company_id && companyNames[load.shipper_company_id]) {
      participants.push(companyNames[load.shipper_company_id]);
    }
    // Add trucking company
    if (load.trucking_company_id && companyNames[load.trucking_company_id]) {
      participants.push(companyNames[load.trucking_company_id]);
    }
    // Add driver
    if (load.driver_id && userNames[load.driver_id]) {
      const d = userNames[load.driver_id];
      participants.push(`${d.first_name} ${d.last_name}`);
    }

    return {
      load_id: load.id,
      reference_number: load.reference_number,
      route: `${load.origin_city}, ${load.origin_state} → ${load.dest_city}, ${load.dest_state}`,
      status: load.status,
      participants,
      unread_count: unreadCounts[load.id] || 0,
      last_message: lastMessage
        ? {
            content: lastMessage.content,
            sender_name: userNames[lastMessage.sender_id]
              ? `${userNames[lastMessage.sender_id].first_name} ${userNames[lastMessage.sender_id].last_name}`
              : "Unknown",
            sender_role: userNames[lastMessage.sender_id]?.role || "unknown",
            created_at: lastMessage.created_at,
          }
        : null,
    };
  });

  // Sort: conversations with unread first, then by latest message time
  conversations.sort((a, b) => {
    if (a.unread_count > 0 && b.unread_count === 0) return -1;
    if (a.unread_count === 0 && b.unread_count > 0) return 1;
    const aTime = a.last_message?.created_at || "";
    const bTime = b.last_message?.created_at || "";
    return bTime.localeCompare(aTime);
  });

  return NextResponse.json(conversations);
}
