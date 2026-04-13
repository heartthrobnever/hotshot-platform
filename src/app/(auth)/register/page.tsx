"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-context";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";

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
  const [driverType, setDriverType] = useState<"independent" | "company">("independent");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const router = useRouter();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Independent drivers never pass a company_name
      const payload =
        formData.role === "driver" && driverType === "independent"
          ? { ...formData, company_name: "" }
          : formData;
      await register(payload);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const needsCompany =
    formData.role === "shipper" ||
    formData.role === "dispatcher" ||
    (formData.role === "driver" && driverType === "company");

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

            {formData.role === "driver" && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-purple-300">
                  Driver type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDriverType("independent")}
                    className={`px-3 py-2 rounded-lg border text-sm text-left transition-colors ${
                      driverType === "independent"
                        ? "border-blue-500 bg-blue-50 dark:border-purple-500 dark:bg-purple-800"
                        : "border-gray-200 hover:border-gray-300 dark:border-purple-700 dark:hover:border-purple-600"
                    }`}
                  >
                    <p className="font-medium text-gray-900 dark:text-purple-100">Independent</p>
                    <p className="text-xs text-gray-500 dark:text-purple-400">Owner-operator, no company</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDriverType("company")}
                    className={`px-3 py-2 rounded-lg border text-sm text-left transition-colors ${
                      driverType === "company"
                        ? "border-blue-500 bg-blue-50 dark:border-purple-500 dark:bg-purple-800"
                        : "border-gray-200 hover:border-gray-300 dark:border-purple-700 dark:hover:border-purple-600"
                    }`}
                  >
                    <p className="font-medium text-gray-900 dark:text-purple-100">Company driver</p>
                    <p className="text-xs text-gray-500 dark:text-purple-400">Drive for a trucking company</p>
                  </button>
                </div>
                {driverType === "independent" && (
                  <p className="text-xs text-gray-500 dark:text-purple-400">
                    Independent drivers can browse and claim loads directly without a dispatcher.
                  </p>
                )}
              </div>
            )}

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
                placeholder={
                  formData.role === "shipper"
                    ? "Your shipping company"
                    : formData.role === "driver"
                      ? "The trucking company you drive for"
                      : "Your trucking company"
                }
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
