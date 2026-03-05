"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { Message } from "@/types/database";

export default function MessagesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;

    const fetchMessages = async () => {
      try {
        const data = await apiClient.getUnreadMessages();
        setMessages(data);
      } catch {
        // API may not be connected
      } finally {
        setLoading(false);
      }
    };

    fetchMessages();
  }, [user]);

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100 mb-6">Messages</h1>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : messages.length > 0 ? (
        <div className="space-y-3">
          {messages.map((msg) => (
            <Card key={msg.id}>
              <CardContent>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-gray-900 dark:text-purple-100">{msg.content}</p>
                    <p className="text-xs text-gray-500 dark:text-purple-400 mt-1">
                      Load: {msg.load_id} &middot;{" "}
                      {new Date(msg.created_at).toLocaleString()}
                    </p>
                  </div>
                  {!msg.is_read && (
                    <span className="inline-block w-2 h-2 bg-blue-600 dark:bg-purple-400 rounded-full mt-2" />
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <p className="text-gray-500 dark:text-purple-400 text-center">No unread messages</p>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
