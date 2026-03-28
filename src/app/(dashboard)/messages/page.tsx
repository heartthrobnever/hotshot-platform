"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/badge";
import { LOAD_STATUS_LABELS, LOAD_STATUS_COLORS } from "@/lib/constants";

interface Conversation {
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
}

interface EnrichedMessage {
  id: string;
  load_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
  sender_name: string;
  sender_role: string;
}

const ROLE_COLORS: Record<string, string> = {
  shipper: "text-blue-600 dark:text-blue-400",
  dispatcher: "text-purple-600 dark:text-purple-400",
  driver: "text-green-600 dark:text-green-400",
  admin: "text-red-600 dark:text-red-400",
};

function formatTime(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function formatMessageTime(dateStr: string) {
  const date = new Date(dateStr);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatMessageDate(dateStr: string) {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

export default function MessagesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedLoadId, setSelectedLoadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<EnrichedMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [showConvoList, setShowConvoList] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  const fetchConversations = useCallback(async () => {
    try {
      const data = await apiClient.getConversations();
      setConversations(data);
    } catch {
      // API may not be connected
    } finally {
      setLoadingConvos(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchConversations();
  }, [user, fetchConversations]);

  // Handle load_id from URL query param
  useEffect(() => {
    const loadId = searchParams.get("load_id");
    if (loadId && !selectedLoadId) {
      setSelectedLoadId(loadId);
      setShowConvoList(false);
    }
  }, [searchParams, selectedLoadId]);

  const fetchMessages = useCallback(async (loadId: string) => {
    setLoadingMessages(true);
    try {
      const data = await apiClient.getLoadMessages(loadId) as EnrichedMessage[];
      setMessages(data);
    } catch {
      // Failed to fetch
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedLoadId) return;
    fetchMessages(selectedLoadId);

    // Poll for new messages every 5 seconds
    pollRef.current = setInterval(() => {
      fetchMessages(selectedLoadId);
    }, 5000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [selectedLoadId, fetchMessages]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!newMessage.trim() || !selectedLoadId || sending) return;

    setSending(true);
    try {
      await apiClient.sendMessage(selectedLoadId, newMessage.trim());
      setNewMessage("");
      await fetchMessages(selectedLoadId);
      // Refresh conversation list to update last message
      fetchConversations();
    } catch {
      // Failed to send
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const selectConversation = (loadId: string) => {
    setSelectedLoadId(loadId);
    setShowConvoList(false);
    // Update unread count locally
    setConversations((prev) =>
      prev.map((c) => (c.load_id === loadId ? { ...c, unread_count: 0 } : c))
    );
  };

  const selectedConvo = conversations.find((c) => c.load_id === selectedLoadId);

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  // Group messages by date
  const groupedMessages: { date: string; messages: EnrichedMessage[] }[] = [];
  let currentGroup: { date: string; messages: EnrichedMessage[] } | null = null;
  for (const msg of messages) {
    const dateKey = new Date(msg.created_at).toDateString();
    if (!currentGroup || currentGroup.date !== dateKey) {
      currentGroup = { date: dateKey, messages: [] };
      groupedMessages.push(currentGroup);
    }
    currentGroup.messages.push(msg);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100 mb-6">Messages</h1>

      <div className="flex h-[calc(100vh-12rem)] rounded-xl border border-gray-200 dark:border-purple-800 overflow-hidden bg-white dark:bg-purple-900">
        {/* Conversation List */}
        <div
          className={`w-full md:w-96 md:min-w-[24rem] border-r border-gray-200 dark:border-purple-800 flex flex-col ${
            !showConvoList ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="px-4 py-3 border-b border-gray-200 dark:border-purple-800">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-purple-300">
              Conversations
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingConvos ? (
              <div className="flex justify-center py-16">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-16 px-4">
                <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <p className="mt-2 text-sm text-gray-500 dark:text-purple-400">
                  No conversations yet
                </p>
                <p className="mt-1 text-xs text-gray-400 dark:text-purple-500">
                  Messages will appear here when you interact with loads
                </p>
              </div>
            ) : (
              conversations.map((convo) => (
                <button
                  key={convo.load_id}
                  onClick={() => selectConversation(convo.load_id)}
                  className={`w-full text-left px-4 py-3 border-b border-gray-100 dark:border-purple-800/50 hover:bg-gray-50 dark:hover:bg-purple-800/50 transition-colors ${
                    selectedLoadId === convo.load_id
                      ? "bg-blue-50 dark:bg-purple-800/70 border-l-2 border-l-blue-600 dark:border-l-purple-400"
                      : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-gray-900 dark:text-purple-100 truncate">
                          {convo.reference_number}
                        </span>
                        <Badge className={LOAD_STATUS_COLORS[convo.status] || "bg-gray-100 text-gray-800"}>
                          {LOAD_STATUS_LABELS[convo.status] || convo.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-purple-400 mt-0.5 truncate">
                        {convo.route}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-purple-500 mt-0.5 truncate">
                        {convo.participants.join(" · ")}
                      </p>
                      {convo.last_message && (
                        <p className="text-xs text-gray-600 dark:text-purple-300 mt-1 truncate">
                          <span className="font-medium">{convo.last_message.sender_name}:</span>{" "}
                          {convo.last_message.content}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {convo.last_message && (
                        <span className="text-[10px] text-gray-400 dark:text-purple-500">
                          {formatTime(convo.last_message.created_at)}
                        </span>
                      )}
                      {convo.unread_count > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 text-[10px] font-bold text-white bg-blue-600 dark:bg-purple-500 rounded-full">
                          {convo.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Message Thread */}
        <div
          className={`flex-1 flex flex-col ${
            showConvoList ? "hidden md:flex" : "flex"
          }`}
        >
          {selectedLoadId && selectedConvo ? (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-gray-200 dark:border-purple-800 flex items-center gap-3">
                <button
                  onClick={() => setShowConvoList(true)}
                  className="md:hidden p-1 text-gray-500 dark:text-purple-400 hover:text-gray-700 dark:hover:text-purple-200"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-purple-100">
                      {selectedConvo.reference_number}
                    </h2>
                    <Badge className={LOAD_STATUS_COLORS[selectedConvo.status] || "bg-gray-100 text-gray-800"}>
                      {LOAD_STATUS_LABELS[selectedConvo.status] || selectedConvo.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-purple-400 truncate">
                    {selectedConvo.route} · {selectedConvo.participants.join(", ")}
                  </p>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                {loadingMessages && messages.length === 0 ? (
                  <div className="flex justify-center py-16">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-16">
                    <svg className="mx-auto h-12 w-12 text-gray-400 dark:text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                    <p className="mt-2 text-sm text-gray-500 dark:text-purple-400">
                      No messages yet
                    </p>
                    <p className="mt-1 text-xs text-gray-400 dark:text-purple-500">
                      Send the first message to start the conversation
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {groupedMessages.map((group) => (
                      <div key={group.date}>
                        <div className="flex items-center gap-2 my-4">
                          <div className="flex-1 border-t border-gray-200 dark:border-purple-800" />
                          <span className="text-[10px] font-medium text-gray-400 dark:text-purple-500 uppercase tracking-wider">
                            {formatMessageDate(group.messages[0].created_at)}
                          </span>
                          <div className="flex-1 border-t border-gray-200 dark:border-purple-800" />
                        </div>
                        <div className="space-y-3">
                          {group.messages.map((msg) => {
                            const isMe = msg.sender_id === user.id;
                            return (
                              <div
                                key={msg.id}
                                className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${
                                    isMe
                                      ? "bg-blue-600 dark:bg-purple-600 text-white rounded-br-md"
                                      : "bg-gray-100 dark:bg-purple-800 text-gray-900 dark:text-purple-100 rounded-bl-md"
                                  }`}
                                >
                                  {!isMe && (
                                    <p className={`text-xs font-semibold mb-0.5 ${ROLE_COLORS[msg.sender_role] || "text-gray-600 dark:text-purple-300"}`}>
                                      {msg.sender_name}
                                      <span className="ml-1 font-normal opacity-75 capitalize">
                                        ({msg.sender_role})
                                      </span>
                                    </p>
                                  )}
                                  <p className="text-sm whitespace-pre-wrap break-words">
                                    {msg.content}
                                  </p>
                                  <p
                                    className={`text-[10px] mt-1 ${
                                      isMe
                                        ? "text-blue-200 dark:text-purple-300"
                                        : "text-gray-400 dark:text-purple-500"
                                    }`}
                                  >
                                    {formatMessageTime(msg.created_at)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Message Input */}
              <div className="px-4 py-3 border-t border-gray-200 dark:border-purple-800">
                <div className="flex items-end gap-2">
                  <textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a message..."
                    rows={1}
                    className="flex-1 resize-none rounded-xl border border-gray-300 dark:border-purple-750 bg-white dark:bg-purple-850 px-4 py-2.5 text-sm text-gray-900 dark:text-purple-100 placeholder-gray-400 dark:placeholder-purple-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-purple-500 focus:border-transparent"
                    style={{ maxHeight: "120px" }}
                    onInput={(e) => {
                      const target = e.target as HTMLTextAreaElement;
                      target.style.height = "auto";
                      target.style.height = Math.min(target.scrollHeight, 120) + "px";
                    }}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={!newMessage.trim() || sending}
                    loading={sending}
                    size="md"
                    className="rounded-xl shrink-0"
                  >
                    Send
                  </Button>
                </div>
                <p className="text-[10px] text-gray-400 dark:text-purple-500 mt-1">
                  Press Enter to send, Shift+Enter for new line
                </p>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <svg className="mx-auto h-16 w-16 text-gray-300 dark:text-purple-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <p className="mt-3 text-sm text-gray-500 dark:text-purple-400">
                  Select a conversation to start messaging
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
