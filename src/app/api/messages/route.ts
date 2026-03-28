import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MessageCreateRequest } from "@/types/database";

// POST /api/messages - Send a message on a load
export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const body: MessageCreateRequest = await request.json();

    if (!body.load_id || !body.content) {
      return NextResponse.json({ error: "load_id and content are required" }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Verify load exists and user is involved
    const { data: load, error } = await supabase
      .from("loads")
      .select("shipper_company_id, trucking_company_id, driver_id")
      .eq("id", body.load_id)
      .single();

    if (error || !load) {
      return NextResponse.json({ error: "Load not found" }, { status: 404 });
    }

    const isInvolved =
      load.shipper_company_id === user.company_id ||
      load.trucking_company_id === user.company_id ||
      load.driver_id === user.id;

    if (!isInvolved) {
      return NextResponse.json({ error: "You are not involved in this load" }, { status: 403 });
    }

    const { data: message, error: insertError } = await supabase
      .from("messages")
      .insert({
        load_id: body.load_id,
        sender_id: user.id,
        content: body.content,
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
    }

    return NextResponse.json(message, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// GET /api/messages?load_id=xxx - Get messages for a load
export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request);
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const loadId = searchParams.get("load_id");

  if (!loadId) {
    return NextResponse.json({ error: "load_id is required" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Verify user is involved in load
  const { data: load, error } = await supabase
    .from("loads")
    .select("shipper_company_id, trucking_company_id, driver_id")
    .eq("id", loadId)
    .single();

  if (error || !load) {
    return NextResponse.json({ error: "Load not found" }, { status: 404 });
  }

  const isInvolved =
    load.shipper_company_id === user.company_id ||
    load.trucking_company_id === user.company_id ||
    load.driver_id === user.id;

  if (!isInvolved) {
    return NextResponse.json({ error: "You are not involved in this load" }, { status: 403 });
  }

  const { data: messages, error: fetchError } = await supabase
    .from("messages")
    .select("*")
    .eq("load_id", loadId)
    .order("created_at", { ascending: true });

  if (fetchError) {
    return NextResponse.json({ error: "Failed to fetch messages" }, { status: 500 });
  }

  // Get sender info for all messages
  const senderIds = [...new Set((messages || []).map((m) => m.sender_id))];
  const senderMap: Record<string, { first_name: string; last_name: string; role: string }> = {};
  if (senderIds.length > 0) {
    const { data: senders } = await supabase
      .from("users")
      .select("id, first_name, last_name, role")
      .in("id", senderIds);
    if (senders) {
      for (const s of senders) {
        senderMap[s.id] = { first_name: s.first_name, last_name: s.last_name, role: s.role };
      }
    }
  }

  // Enrich messages with sender info
  const enrichedMessages = (messages || []).map((msg) => ({
    ...msg,
    sender_name: senderMap[msg.sender_id]
      ? `${senderMap[msg.sender_id].first_name} ${senderMap[msg.sender_id].last_name}`
      : "Unknown",
    sender_role: senderMap[msg.sender_id]?.role || "unknown",
  }));

  // Mark as read
  await supabase
    .from("messages")
    .update({ is_read: true })
    .eq("load_id", loadId)
    .neq("sender_id", user.id);

  return NextResponse.json(enrichedMessages);
}
