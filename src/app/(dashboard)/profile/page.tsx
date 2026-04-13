"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { createClient } from "@/lib/supabase/client";

type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  company_id?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  cdl_number?: string | null;
  cdl_state?: string | null;
  cdl_expiration?: string | null;
  cdl_verified?: boolean;
  company_name?: string | null;
  mc_number?: string | null;
  dot_number?: string | null;
  company_verified?: boolean;
  is_verified?: boolean;
};

type VerificationStatus = "unverified" | "pending" | "verified";

async function fetchWithAuth(path: string, options: RequestInit = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return fetch(path, { ...options, headers });
}

function VerificationBadge({ status }: { status: VerificationStatus }) {
  const config = {
    verified: { label: "Verified", bg: "bg-green-100 dark:bg-green-900", text: "text-green-800 dark:text-green-200", icon: "\u2713" },
    pending: { label: "Pending Review", bg: "bg-yellow-100 dark:bg-yellow-900", text: "text-yellow-800 dark:text-yellow-200", icon: "\u23F3" },
    unverified: { label: "Not Verified", bg: "bg-red-100 dark:bg-red-900", text: "text-red-800 dark:text-red-200", icon: "\u2717" },
  };
  const c = config[status];
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${c.bg} ${c.text}`}>
      {c.icon} {c.label}
    </span>
  );
}

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY","DC",
];

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // CDL fields
  const [cdlNumber, setCdlNumber] = useState("");
  const [cdlState, setCdlState] = useState("");
  const [cdlExpiration, setCdlExpiration] = useState("");

  // Company fields
  const [mcNumber, setMcNumber] = useState("");
  const [dotNumber, setDotNumber] = useState("");

  useEffect(() => {
    if (!user) return;

    const fetchProfile = async () => {
      try {
        const res = await fetchWithAuth("/api/users/profile");
        if (res.ok) {
          const data = await res.json();
          setProfile(data);
          setBio(data.bio || "");
          setAvatarUrl(data.avatar_url || "");
          setCdlNumber(data.cdl_number || "");
          setCdlState(data.cdl_state || "");
          setCdlExpiration(data.cdl_expiration || "");
          setMcNumber(data.mc_number || "");
          setDotNumber(data.dot_number || "");
        } else {
          console.error("Failed to fetch profile:", await res.text());
        }
      } catch (err) {
        console.error("Profile fetch error:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [user]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !profile) return;

    const file = e.target.files[0];
    const fileExt = file.name.split(".").pop();
    const fileName = `${profile.id}.${fileExt}`;
    const filePath = `avatars/${fileName}`;

    setUploading(true);

    const supabase = createClient();
    const { error } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (error) {
      console.error("Upload error:", error);
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const newAvatarUrl = data.publicUrl;
    setAvatarUrl(newAvatarUrl);

    await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({ avatar_url: newAvatarUrl }),
    });

    setUploading(false);
  };

  const handleBioSave = async () => {
    if (!profile) return;
    setSaving(true);
    setSaveMessage(null);

    const res = await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({ bio }),
    });

    if (res.ok) {
      setProfile({ ...profile, bio });
      setSaveMessage("Bio saved successfully.");
    }
    setSaving(false);
  };

  const handleCdlSave = async () => {
    if (!profile) return;
    setSaving(true);
    setSaveMessage(null);

    const res = await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({
        cdl_number: cdlNumber,
        cdl_state: cdlState,
        cdl_expiration: cdlExpiration || null,
      }),
    });

    if (res.ok) {
      const updated = await res.json();
      setProfile(updated);
      setSaveMessage("CDL information submitted for verification.");
    }
    setSaving(false);
  };

  const handleCompanySave = async () => {
    if (!profile) return;
    setSaving(true);
    setSaveMessage(null);

    const res = await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({
        mc_number: mcNumber,
        dot_number: dotNumber,
      }),
    });

    if (res.ok) {
      const updated = await res.json();
      setProfile(updated);
      setSaveMessage("Company verification info submitted for review.");
    }
    setSaving(false);
  };

  const getDriverVerificationStatus = (): VerificationStatus => {
    if (profile?.cdl_verified) return "verified";
    if (profile?.cdl_number) return "pending";
    return "unverified";
  };

  const getCompanyVerificationStatus = (): VerificationStatus => {
    if (profile?.company_verified) return "verified";
    if (profile?.mc_number || profile?.dot_number) return "pending";
    return "unverified";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!profile) return <p>Profile not found.</p>;

  const isDriver = profile.role === "driver";
  const isShipperOrDispatcher = profile.role === "shipper" || profile.role === "dispatcher";

  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      {/* Save message */}
      {saveMessage && (
        <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-200 px-4 py-3 rounded">
          {saveMessage}
        </div>
      )}

      {/* Avatar */}
      <div className="flex items-center space-x-4">
        <img
          src={avatarUrl || "/default-avatar.png"}
          alt="Avatar"
          className="w-24 h-24 rounded-full object-cover border"
        />
        <div>
          <label className="cursor-pointer text-sm text-blue-600 hover:underline">
            {uploading ? "Uploading..." : "Change Avatar"}
            <input type="file" className="hidden" onChange={handleFileChange} />
          </label>
        </div>
      </div>

      {/* Name / Role (email hidden) */}
      <div className="space-y-1">
        <p>
          <strong>Name:</strong> {profile.first_name} {profile.last_name}
        </p>
        <p>
          <strong>Role:</strong> {profile.role}
          {isDriver && !profile.company_id && (
            <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-purple-800 dark:text-purple-200">
              Independent / Owner-Operator
            </span>
          )}
          {isDriver && profile.company_name && (
            <span className="ml-2 text-sm text-gray-500 dark:text-purple-400">
              &middot; {profile.company_name}
            </span>
          )}
        </p>
      </div>

      {/* Bio */}
      <div className="space-y-2">
        <label className="block font-medium">Bio</label>
        <textarea
          className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
          rows={4}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
        <button
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          onClick={handleBioSave}
          disabled={saving}
        >
          {saving ? "Saving..." : "Save Bio"}
        </button>
      </div>

      {/* CDL Verification - Drivers only */}
      {isDriver && (
        <div className="border rounded-lg p-6 space-y-4 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">CDL Verification</h2>
            <VerificationBadge status={getDriverVerificationStatus()} />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Provide your Commercial Driver&apos;s License details to get verified. Verified drivers are trusted by shippers and get priority on loads.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">CDL Number</label>
              <input
                type="text"
                className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
                placeholder="e.g. D1234567"
                value={cdlNumber}
                onChange={(e) => setCdlNumber(e.target.value)}
                disabled={profile.cdl_verified}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Issuing State</label>
              <select
                className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
                value={cdlState}
                onChange={(e) => setCdlState(e.target.value)}
                disabled={profile.cdl_verified}
              >
                <option value="">Select state...</option>
                {US_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Expiration Date</label>
              <input
                type="date"
                className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
                value={cdlExpiration}
                onChange={(e) => setCdlExpiration(e.target.value)}
                disabled={profile.cdl_verified}
              />
            </div>
          </div>
          {!profile.cdl_verified && (
            <button
              className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
              onClick={handleCdlSave}
              disabled={saving || !cdlNumber || !cdlState}
            >
              {saving ? "Submitting..." : "Submit for Verification"}
            </button>
          )}
          {profile.cdl_verified && (
            <p className="text-sm text-green-600 dark:text-green-400">Your CDL has been verified. Contact support to update your license details.</p>
          )}
        </div>
      )}

      {/* Company Verification - Shippers and Dispatchers */}
      {isShipperOrDispatcher && (
        <div className="border rounded-lg p-6 space-y-4 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Company Verification</h2>
            <VerificationBadge status={getCompanyVerificationStatus()} />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Provide your MC and/or DOT numbers to verify your company is legitimate. Verified companies build trust with drivers.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">MC Number</label>
              <input
                type="text"
                className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
                placeholder="e.g. MC-123456"
                value={mcNumber}
                onChange={(e) => setMcNumber(e.target.value)}
                disabled={profile.company_verified}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">DOT Number</label>
              <input
                type="text"
                className="w-full border rounded-md p-2 dark:bg-gray-800 dark:border-gray-600"
                placeholder="e.g. 1234567"
                value={dotNumber}
                onChange={(e) => setDotNumber(e.target.value)}
                disabled={profile.company_verified}
              />
            </div>
          </div>
          {!profile.company_verified && (
            <button
              className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
              onClick={handleCompanySave}
              disabled={saving || (!mcNumber && !dotNumber)}
            >
              {saving ? "Submitting..." : "Submit for Verification"}
            </button>
          )}
          {profile.company_verified && (
            <p className="text-sm text-green-600 dark:text-green-400">Your company has been verified. Contact support to update your details.</p>
          )}
        </div>
      )}
    </div>
  );
}
