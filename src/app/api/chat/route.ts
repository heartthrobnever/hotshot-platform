import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const SYSTEM_PROMPT = `You are a helpful support assistant for Hotshot, a direct freight marketplace platform that connects shippers with dispatchers and drivers — cutting out the traditional broker.

Key facts about Hotshot:
- Shippers post loads with pickup/delivery details and rates
- Dispatchers browse and claim available loads, then assign them to drivers
- Drivers accept loads, update status in real-time, and deliver freight
- The platform charges a 5-8% fee instead of the typical 15-20% broker cut
- Supported trailer types: flatbed, gooseneck, lowboy, step deck, enclosed, reefer
- Load statuses flow: draft → posted → claimed → assigned → in_transit → delivered → completed

Be concise, friendly, and helpful. If you don't know something specific about a user's account, suggest they check the relevant page or contact support. Keep responses short (2-3 sentences max) unless the user asks for more detail.`;

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Chat is not configured. Please set ANTHROPIC_API_KEY." },
        { status: 503 }
      );
    }

    const { messages } = await request.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Messages are required" },
        { status: 400 }
      );
    }

    const client = new Anthropic({ apiKey });

    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages: messages.map((m: { role: string; content: string }) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

    const textBlock = response.content.find((block) => block.type === "text");
    const reply = textBlock ? textBlock.text : "Sorry, I couldn't generate a response.";

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Failed to get a response. Please try again." },
      { status: 500 }
    );
  }
}
