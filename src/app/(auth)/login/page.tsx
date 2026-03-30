"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();
  const [showResend, setShowResend] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setShowResend(false);
    setLoading(true);
  
    try {
      const supabase = createClient(); // import this from "@/lib/supabase/client"
  
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) throw error;
      
      // Supabase sends back a session even if not confirmed, so check confirmation
      const user = data.user;
      if (!user?.email_confirmed_at) {
        setShowResend(true);
        setError("Please verify your email before logging in.");
        await supabase.auth.signOut(); // log out to prevent session
        return;
      }
  
      // proceed if verified
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
      });
      if (error) throw error;
      setError("Verification email resent! Check your inbox.");
      setShowResend(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend email");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-purple-900 rounded-2xl shadow-sm border border-gray-200 dark:border-purple-800 p-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">Welcome back</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-purple-300">Sign in to your Hotshot account</p>

          {error && (
            <div className="mt-4 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Input
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />

            <Input
              id="password"
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />

            <Button type="submit" loading={loading} className="w-full">
              Sign in
            </Button>
            {showResend && (
              <Button onClick={handleResend} loading={loading} className="w-full mt-2">
                Resend Verification Email
              </Button>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-gray-600 dark:text-purple-300">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="text-blue-600 hover:text-blue-700 dark:text-purple-400 dark:hover:text-purple-300 font-medium">
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
