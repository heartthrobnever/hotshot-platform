"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-context";
import { apiClient } from "@/lib/api-client";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function NewLoadPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    origin_company_name: "",
    origin_address: "",
    origin_city: "",
    origin_state: "",
    origin_zip: "",
    origin_contact_name: "",
    origin_contact_phone: "",
    dest_company_name: "",
    dest_address: "",
    dest_city: "",
    dest_state: "",
    dest_zip: "",
    dest_contact_name: "",
    dest_contact_phone: "",
    pickup_date: "",
    delivery_date: "",
    description: "",
    weight_lbs: "",
    piece_count: "",
    commodity_type: "",
    trailer_type_required: "",
    requires_tarping: false,
    requires_chains: false,
    hazmat: false,
    special_instructions: "",
    rate_offered: "",
  });

  if (user?.role !== "shipper") {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <p className="text-gray-500 dark:text-purple-400">Only shippers can post loads.</p>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await apiClient.createLoad({
        ...formData,
        weight_lbs: parseInt(formData.weight_lbs),
        piece_count: formData.piece_count ? parseInt(formData.piece_count) : undefined,
        rate_offered: parseFloat(formData.rate_offered),
        trailer_type_required: formData.trailer_type_required || undefined,
      });
      router.push("/loads");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create load");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-purple-100 mb-6">Post a New Load</h1>

      {error && (
        <div className="mb-6 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Origin */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-purple-100">Origin</h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input id="origin_company_name" name="origin_company_name" label="Company Name" value={formData.origin_company_name} onChange={handleChange} />
            <Input id="origin_contact_name" name="origin_contact_name" label="Contact Name" value={formData.origin_contact_name} onChange={handleChange} />
            <Input id="origin_address" name="origin_address" label="Address" value={formData.origin_address} onChange={handleChange} required className="md:col-span-2" />
            <Input id="origin_city" name="origin_city" label="City" value={formData.origin_city} onChange={handleChange} required />
            <div className="grid grid-cols-2 gap-3">
              <Input id="origin_state" name="origin_state" label="State" value={formData.origin_state} onChange={handleChange} required placeholder="TX" />
              <Input id="origin_zip" name="origin_zip" label="ZIP" value={formData.origin_zip} onChange={handleChange} />
            </div>
            <Input id="origin_contact_phone" name="origin_contact_phone" label="Contact Phone" value={formData.origin_contact_phone} onChange={handleChange} />
          </CardContent>
        </Card>

        {/* Destination */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-purple-100">Destination</h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input id="dest_company_name" name="dest_company_name" label="Company Name" value={formData.dest_company_name} onChange={handleChange} />
            <Input id="dest_contact_name" name="dest_contact_name" label="Contact Name" value={formData.dest_contact_name} onChange={handleChange} />
            <Input id="dest_address" name="dest_address" label="Address" value={formData.dest_address} onChange={handleChange} required className="md:col-span-2" />
            <Input id="dest_city" name="dest_city" label="City" value={formData.dest_city} onChange={handleChange} required />
            <div className="grid grid-cols-2 gap-3">
              <Input id="dest_state" name="dest_state" label="State" value={formData.dest_state} onChange={handleChange} required placeholder="CA" />
              <Input id="dest_zip" name="dest_zip" label="ZIP" value={formData.dest_zip} onChange={handleChange} />
            </div>
            <Input id="dest_contact_phone" name="dest_contact_phone" label="Contact Phone" value={formData.dest_contact_phone} onChange={handleChange} />
          </CardContent>
        </Card>

        {/* Schedule */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-purple-100">Schedule</h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input id="pickup_date" name="pickup_date" label="Pickup Date" type="datetime-local" value={formData.pickup_date} onChange={handleChange} required />
            <Input id="delivery_date" name="delivery_date" label="Delivery Date (optional)" type="datetime-local" value={formData.delivery_date} onChange={handleChange} />
          </CardContent>
        </Card>

        {/* Freight Details */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-purple-100">Freight Details</h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input id="weight_lbs" name="weight_lbs" label="Weight (lbs)" type="number" value={formData.weight_lbs} onChange={handleChange} required placeholder="10000" />
            <Input id="piece_count" name="piece_count" label="Piece Count" type="number" value={formData.piece_count} onChange={handleChange} />
            <Input id="commodity_type" name="commodity_type" label="Commodity Type" value={formData.commodity_type} onChange={handleChange} placeholder="e.g., Steel beams" />
            <Select
              id="trailer_type_required"
              name="trailer_type_required"
              label="Trailer Type Required"
              value={formData.trailer_type_required}
              onChange={handleChange}
              options={[
                { value: "", label: "Any" },
                { value: "flatbed", label: "Flatbed" },
                { value: "gooseneck", label: "Gooseneck" },
                { value: "lowboy", label: "Lowboy" },
                { value: "step_deck", label: "Step Deck" },
                { value: "enclosed", label: "Enclosed" },
                { value: "reefer", label: "Reefer" },
              ]}
            />
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-purple-300 mb-1">Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={3}
                className="block w-full rounded-lg border border-gray-300 dark:border-purple-750 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-purple-850 dark:text-purple-100 dark:focus:ring-purple-500 dark:focus:border-purple-500 dark:placeholder-purple-400"
                placeholder="Describe the freight..."
              />
            </div>
            <div className="md:col-span-2 flex space-x-6">
              <label className="flex items-center space-x-2">
                <input type="checkbox" name="requires_tarping" checked={formData.requires_tarping} onChange={handleChange} className="rounded border-gray-300 dark:border-purple-750 dark:bg-purple-850" />
                <span className="text-sm text-gray-700 dark:text-purple-300">Requires Tarping</span>
              </label>
              <label className="flex items-center space-x-2">
                <input type="checkbox" name="requires_chains" checked={formData.requires_chains} onChange={handleChange} className="rounded border-gray-300 dark:border-purple-750 dark:bg-purple-850" />
                <span className="text-sm text-gray-700 dark:text-purple-300">Requires Chains</span>
              </label>
              <label className="flex items-center space-x-2">
                <input type="checkbox" name="hazmat" checked={formData.hazmat} onChange={handleChange} className="rounded border-gray-300 dark:border-purple-750 dark:bg-purple-850" />
                <span className="text-sm text-gray-700 dark:text-purple-300">Hazmat</span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Pricing */}
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-purple-100">Pricing</h2>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              id="rate_offered"
              name="rate_offered"
              label="Rate Offered ($)"
              type="number"
              step="0.01"
              value={formData.rate_offered}
              onChange={handleChange}
              required
              placeholder="1500.00"
            />
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-purple-300 mb-1">Special Instructions</label>
              <textarea
                name="special_instructions"
                value={formData.special_instructions}
                onChange={handleChange}
                rows={2}
                className="block w-full rounded-lg border border-gray-300 dark:border-purple-750 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 dark:bg-purple-850 dark:text-purple-100 dark:focus:ring-purple-500 dark:focus:border-purple-500 dark:placeholder-purple-400"
                placeholder="Any special requirements..."
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex space-x-4">
          <Button type="submit" loading={loading} size="lg">
            Create Load
          </Button>
          <Button type="button" variant="secondary" size="lg" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
