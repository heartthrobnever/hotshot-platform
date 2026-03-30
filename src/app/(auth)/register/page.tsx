"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { createCacheKey } from "next/dist/client/components/segment-cache/cache-key";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    phone: "",
    role: "shipper",
    company_name: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const router = useRouter();
  

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await register(formData);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
  
    try {
      const supabase = createClient();
  
      // Sign up user
      const { data, error } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            first_name: formData.first_name,
            last_name: formData.last_name,
            phone: formData.phone,
            role: formData.role,
            company_name: formData.company_name || null,
          },
        },
      });
  
      if (error) {
        setError(error.message);
        return;
      }
      alert(
        "Account created! A verification email has been sent. Please check your inbox before logging in."
      );
      router.push("/login");
  
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const needsCompany = formData.role === "shipper" || formData.role === "dispatcher";

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-purple-900 rounded-2xl shadow-sm border border-gray-200 dark:border-purple-800 p-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100">Create your account</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-purple-300">Join the Hotshot freight marketplace</p>

          {error && (
            <div className="mt-4 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Select
              id="role"
              name="role"
              label="I am a..."
              value={formData.role}
              onChange={handleChange}
              options={[
                { value: "shipper", label: "Shipper - I need freight moved" },
                { value: "dispatcher", label: "Dispatcher - I manage drivers" },
                { value: "driver", label: "Driver - I haul freight" },
              ]}
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                id="first_name"
                name="first_name"
                label="First name"
                value={formData.first_name}
                onChange={handleChange}
                required
              />
              <Input
                id="last_name"
                name="last_name"
                label="Last name"
                value={formData.last_name}
                onChange={handleChange}
                required
              />
            </div>

            <Input
              id="email"
              name="email"
              label="Email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="you@company.com"
              required
            />

            <Input
              id="phone"
              name="phone"
              label="Phone (optional)"
              type="tel"
              value={formData.phone}
              onChange={handleChange}
              placeholder="(555) 123-4567"
            />

            <Input
              id="password"
              name="password"
              label="Password"
              type="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Min. 8 characters"
              required
              minLength={8}
            />

            {needsCompany && (
              <Input
                id="company_name"
                name="company_name"
                label="Company name"
                value={formData.company_name}
                onChange={handleChange}
                placeholder={formData.role === "shipper" ? "Your shipping company" : "Your trucking company"}
                required
              />
            )}

            <Button type="submit" loading={loading} className="w-full">
              Create account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-600 dark:text-purple-300">
            Already have an account?{" "}
            <Link href="/login" className="text-blue-600 hover:text-blue-700 dark:text-purple-400 dark:hover:text-purple-300 font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
