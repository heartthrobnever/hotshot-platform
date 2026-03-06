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
  avatar_url?: string | null;
  bio?: string | null;
};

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

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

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

    // Upload to Supabase Storage (storage doesn't use profiles RLS)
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

    // Update profile via API
    await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({ avatar_url: newAvatarUrl }),
    });

    setUploading(false);
  };

  const handleBioSave = async () => {
    if (!profile) return;

    const res = await fetchWithAuth("/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({ bio }),
    });

    if (res.ok) {
      setProfile({ ...profile, bio });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!profile) return <p>Profile not found.</p>;

  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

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

      {/* Name / Email / Role */}
      <div className="space-y-1">
        <p>
          <strong>Name:</strong> {profile.first_name} {profile.last_name}
        </p>
        <p>
          <strong>Email:</strong> {profile.email}
        </p>
        <p>
          <strong>Role:</strong> {profile.role}
        </p>
      </div>

      {/* Bio */}
      <div className="space-y-2">
        <label className="block font-medium">Bio</label>
        <textarea
          className="w-full border rounded-md p-2"
          rows={4}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
        <button
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          onClick={handleBioSave}
        >
          Save Bio
        </button>
      </div>
    </div>
  );
}
